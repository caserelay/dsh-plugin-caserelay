import { msg, type Notice, MessageError } from '@/shared/messages'
import { jobsFolder, parseJob, receiptsFolder } from '@/shared/jobs'
import { reportId } from '@/shared/reports'
import {
  readWorkspaceBytes,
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
    if (!reportId.test(id)) throw new MessageError('error.taskId')
    const root = ctx.sessions.list.getSnapshot().byId[sessionId]?.cwd
    const path = folder + '/' + id + '.json'
    const reply = await readWorkspaceBytes(
      files,
      sessionId,
      root,
      path,
      4 * 1024 * 1024,
    )
    if (!reply.ok && reply.error.code === 'workspace-file/not-found') return
    if (!reply.ok) throw new MessageError('error.pathRead', { value: path })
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
      const errors: Notice[] = []
      if (!list.ok && list.error.code === 'workspace-file/not-found')
        return { jobs, errors }
      if (!list.ok || list.value.path !== jobsFolder || list.value.truncated)
        throw new MessageError('error.readTasks')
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
          errors.push(msg('error.taskRead', { value: id.slice(0, 8) }))
        }
      }
      return { jobs: jobs.sort((a, b) => b.created - a.created), errors }
    },
    async remove(target: Job | Job[]) {
      if (!isCurrent()) throw new MessageError('error.workspaceRetry')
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
