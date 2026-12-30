import { paginate } from '@/client/utils/pagination'
import { jobPending } from '@/shared/jobs'
import type { Job } from '@/types/jobs'

export function paginateTasks(
  jobs: readonly Job[],
  requested: number,
  size: number,
  targetId?: string,
) {
  const pending: Job[] = []
  const history: Job[] = []
  for (const job of jobs) {
    if (jobPending(job)) pending.push(job)
    else history.push(job)
  }
  // 查看详情期间可能有任务结束，优先返回目标任务现在所在的页。
  const target = targetId ? history.findIndex((job) => job.id === targetId) : -1
  const page = target < 0 ? requested : Math.floor(target / size) + 1
  return { pending, total: history.length, ...paginate(history, page, size) }
}
