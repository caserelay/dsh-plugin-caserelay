import { MessageError } from '@/shared/messages'
import { unlink } from 'node:fs/promises'
import { withProjectWrite } from './edits'
import { listProjectFiles, projectFile, readProjectText } from './report-files'
import { jobPending, jobsFolder, parseJob, removableJobs } from '@/shared/jobs'
import { reportId } from '@/shared/reports'
import type { Job } from '@/types/jobs'

type Target = Pick<Job, 'id' | 'revision'>

export function deleteJob(root: string, input: Target | Target[]) {
  return withProjectWrite(root, async () => {
    // 只处理确认时列出的任务，不能把请求发出后才结束的任务一起清掉。
    const targets = new Map<string, number>()
    for (const item of Array.isArray(input) ? input : [input]) {
      if (
        typeof item?.id !== 'string' ||
        !reportId.test(item.id) ||
        !Number.isSafeInteger(item.revision) ||
        targets.has(item.id)
      )
        throw new MessageError('error.taskVersion')
      targets.set(item.id, item.revision)
    }
    if (!targets.size) throw new MessageError('error.noDeleteTasks')

    const jobs: Job[] = []
    const sources = new Map<string, string>()
    for (const entry of await listProjectFiles(root, jobsFolder)) {
      if (!entry.name.endsWith('.json')) continue
      const id = entry.name.slice(0, -5)
      if (!reportId.test(id)) continue
      const source = await readProjectText(root, jobsFolder + '/' + entry.name)
      if (source === undefined) continue
      const job = parseJob(JSON.parse(source))
      if (job.id !== id) throw new MessageError('error.taskMismatch')
      if (targets.has(id)) {
        if (targets.get(id) !== job.revision)
          throw new MessageError('error.taskChanged')
        if (jobPending(job)) throw new MessageError('error.finishedOnly')
        sources.set(id, source)
      } else if (!jobPending(job)) continue
      jobs.push(job)
    }
    if (sources.size !== targets.size)
      throw new MessageError('error.taskChanged')
    const eligible = new Set(removableJobs(jobs).map((job) => job.id))
    if ([...targets.keys()].some((id) => !eligible.has(id)))
      throw new MessageError('error.linkedRetest')

    // 整批先校验，再逐个删除。文件系统出错时告知实际进度。
    let removed = 0
    try {
      for (const [id, source] of sources) {
        const path = jobsFolder + '/' + id + '.json'
        const file = await projectFile(root, path)
        if (!file?.stat || (await readProjectText(root, path)) !== source)
          throw new MessageError('error.taskChanged')
        await unlink(file.file)
        removed++
      }
    } catch (error) {
      if (!removed) throw error
      throw new MessageError(
        'error.partialDelete',
        { done: removed, total: targets.size },
        { cause: error },
      )
    }
  })
}
