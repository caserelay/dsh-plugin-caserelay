import { outcomeLabel } from '@/shared/reports'
import { paginate } from '@/client/utils/pagination'
import type { RetestIndex } from '@/shared/retests'
import type { Report } from '@/types/reports'
import type { ReportPageOptions } from '@/types/ui/reports'

export function paginateReports(
  reports: readonly Report[],
  { query, exceptions, requested, size, targetId }: ReportPageOptions,
  index?: RetestIndex,
  localize?: (report: Report) => string,
) {
  const batches = new Map<string, Report[]>()
  for (const item of reports) {
    // 异常视图按首轮分组，保留本轮范围；多轮复测只显示每条用例的当前结果。
    if (exceptions && item.retest && index?.byReport.has(item.id)) continue
    const group = batches.get(item.batch) ?? []
    group.push(item)
    batches.set(item.batch, group)
  }
  const needle = query.trim().toLowerCase()
  function matches(item: Report, original: Report) {
    if (exceptions && (item.status === 'passed' || item.status === 'flaky'))
      return false
    if (!needle) return true
    return [
      item.title,
      item.path,
      item.environment,
      item.platform,
      item.batch,
      item.batchId ?? '',
      item.originalBatchId ?? '',
      item.id,
      original.batch,
      original.id,
      outcomeLabel(item),
      localize?.(item) ?? '',
    ].some((v) => v.toLowerCase().includes(needle))
  }
  // 汇总使用完整批次，列表仅展示匹配的报告。一个批次只占一个分页名额。
  const groups = [...batches.values()]
    .map((rows) => {
      const visible = rows.flatMap((original) => {
        const item = exceptions
          ? (index?.byReport.get(original.id)?.latest ?? original)
          : original
        return matches(item, original) ? [item] : []
      })
      return { rows, visible: visible.reverse() }
    })
    .filter((group) => group.visible.length > 0)
  const targetIndex = targetId
    ? groups.findIndex((group) => group.visible.some((r) => r.id === targetId))
    : -1
  const page = targetIndex < 0 ? requested : Math.floor(targetIndex / size) + 1
  return { ...paginate(groups, page, size), total: groups.length }
}
