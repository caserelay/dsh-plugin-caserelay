import { unlink } from 'node:fs/promises'
import { withProjectWrite } from './edits'
import { listProjectFiles, projectFile, readProjectText } from './report-files'
import { jobPending, jobsFolder, parseJob, removableJobs } from '@/shared/jobs'
import { reportId } from '@/shared/reports'
import type { Job } from '@/types/jobs'

type Target = Pick<Job, 'id' | 'revision'>
const changed = '任务已变化，请刷新后重试。'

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
        throw new Error('任务编号或版本无效。')
      targets.set(item.id, item.revision)
    }
    if (!targets.size) throw new Error('没有可删除的任务。')

    const jobs: Job[] = []
    const sources = new Map<string, string>()
    for (const entry of await listProjectFiles(root, jobsFolder)) {
      if (!entry.name.endsWith('.json')) continue
      const id = entry.name.slice(0, -5)
      if (!reportId.test(id)) continue
      const source = await readProjectText(root, jobsFolder + '/' + entry.name)
      if (source === undefined) continue
      const job = parseJob(JSON.parse(source))
      if (job.id !== id) throw new Error('任务编号不一致。')
      if (targets.has(id)) {
        if (targets.get(id) !== job.revision) throw new Error(changed)
        if (jobPending(job)) throw new Error('只能删除已结束或已终止的任务。')
        sources.set(id, source)
      } else if (!jobPending(job)) continue
      jobs.push(job)
    }
    if (sources.size !== targets.size) throw new Error(changed)
    const eligible = new Set(removableJobs(jobs).map((job) => job.id))
    if ([...targets.keys()].some((id) => !eligible.has(id)))
      throw new Error('仍有关联复测或重新执行任务，请先完成或终止后再删除。')

    // 整批先校验，再逐个删除。文件系统出错时告知实际进度。
    let removed = 0
    try {
      for (const [id, source] of sources) {
        const path = jobsFolder + '/' + id + '.json'
        const file = await projectFile(root, path)
        if (!file?.stat || (await readProjectText(root, path)) !== source)
          throw new Error(changed)
        await unlink(file.file)
        removed++
      }
    } catch (error) {
      if (!removed) throw error
      throw new Error(
        `已删除 ${removed} / ${targets.size} 条任务，请刷新后重试。`,
        { cause: error },
      )
    }
  })
}
