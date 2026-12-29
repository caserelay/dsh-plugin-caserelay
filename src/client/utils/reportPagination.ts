import { outcomeLabel } from '@/shared/reports'
import { paginate } from '@/client/utils/pagination'
import type { Report } from '@/types/reports'
import type { ReportPageOptions } from '@/types/ui/reports'

export function paginateReports(
  reports: readonly Report[],
  { query, exceptions, requested, size, targetId }: ReportPageOptions,
) {
  const batches = new Map<string, Report[]>()
  for (const item of reports) {
    const group = batches.get(item.batch) ?? []
    group.push(item)
    batches.set(item.batch, group)
  }
  const needle = query.trim().toLowerCase()
  function matches(item: Report) {
    if (exceptions && item.status === 'passed') return false
    if (!needle) return true
    return [
      item.title,
      item.path,
      item.environment,
      item.platform,
      item.batch,
      item.id,
      outcomeLabel(item),
    ].some((v) => v.toLowerCase().includes(needle))
  }
  // 汇总使用完整批次，列表仅展示匹配的报告。一个批次只占一个分页名额。
  const groups = [...batches.values()]
    .map((rows) => ({ rows, visible: rows.filter(matches).reverse() }))
    .filter((group) => group.visible.length > 0)
  const index = targetId
    ? groups.findIndex((group) => group.visible.some((r) => r.id === targetId))
    : -1
  const page = index < 0 ? requested : Math.floor(index / size) + 1
  return { ...paginate(groups, page, size), total: groups.length }
}
