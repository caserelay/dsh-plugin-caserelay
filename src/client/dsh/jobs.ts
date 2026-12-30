import { jobsFolder, parseJob, receiptsFolder } from '@/shared/jobs'
import { reportId } from '@/shared/reports'
import {
  insideWorkspace,
  runProjectCommand,
  workspaceLocation,
} from '@/client/dsh/project'
import type { ClientContext } from '@/types/dsh/client'
import type { Job } from '@/types/jobs'

export function jobStore(
  ctx: ClientContext,
  sessionId: string,
  isCurrent = () => true,
) {
  const files = ctx.remote.workspaceFiles
  async function read(folder: string, id: string) {
    if (!reportId.test(id)) throw new Error('无效任务编号。')
    const root = ctx.sessions.list.getSnapshot().byId[sessionId]?.cwd
    const path = folder + '/' + id + '.json'
    const reply = await files.readBytes(
      sessionId,
      workspaceLocation(root, path),
      {},
    )
    if (!reply.ok && reply.error.code === 'workspace-file/not-found') return
    if (
      !reply.ok ||
      !root ||
      !reply.value.eof ||
      reply.value.data.length > 4194304 ||
      !insideWorkspace(root, reply.value.absolutePath, path)
    )
      throw new Error('无法读取 ' + path)
    return JSON.parse(new TextDecoder().decode(reply.value.data))
  }
  return {
    async load() {
      const root = ctx.sessions.list.getSnapshot().byId[sessionId]?.cwd
      const list = await files.list(
        sessionId,
        workspaceLocation(root, jobsFolder),
      )
      const jobs: Job[] = []
      const errors: string[] = []
      if (!list.ok && list.error.code === 'workspace-file/not-found')
        return { jobs, errors }
      if (!list.ok || list.value.path !== jobsFolder || list.value.truncated)
        throw new Error('无法完整读取任务目录。')
      for (const entry of list.value.entries) {
        const id = entry.name.slice(0, -5)
        if (
          entry.type !== 'file' ||
          !entry.name.endsWith('.json') ||
          !reportId.test(id)
        )
          continue
        try {
          const job = parseJob(await read(jobsFolder, id))
          if (job.id !== id) throw new Error()
          jobs.push(job)
        } catch {
          errors.push('无法读取任务 ' + id.slice(0, 8))
        }
      }
      return { jobs: jobs.sort((a, b) => b.created - a.created), errors }
    },
    async remove(target: Job | Job[]) {
      if (!isCurrent()) throw new Error('工作区已切换，请刷新后重试。')
      const jobs = Array.isArray(target) ? target : [target]
      const refs = jobs.map(({ id, revision }) => ({ id, revision }))
      await runProjectCommand(
        ctx,
        sessionId,
        'delete-job ' + JSON.stringify(refs),
      )
    },
    save: (job: Job) =>
      runProjectCommand(ctx, sessionId, 'save-job ' + JSON.stringify(job)),
    receipt: (id: string): Promise<unknown> => read(receiptsFolder, id),
  }
}
