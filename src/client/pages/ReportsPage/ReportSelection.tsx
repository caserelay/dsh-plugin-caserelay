import { Checkbox } from '@deepseek-ai/dsh-client-ui-primitives'
import type { Report } from '@/types/reports'
import type { ReportSelection } from '@/types/ui/reports'

export function reportDeleteDetail(report: Report, locale: string) {
  return [
    report.path,
    report.environment,
    report.platform.toUpperCase(),
    new Date(report.started).toLocaleString(locale),
    report.source === 'script'
      ? report.tool
      : '#' + (report.batchId?.slice(-8) ?? report.batch.slice(0, 8)),
  ]
    .filter(Boolean)
    .join(' · ')
}

export function ReportCheck({
  selection,
  items,
  label,
}: {
  selection: ReportSelection
  items: Report[]
  label: string
}) {
  const count = items.filter((r) => selection.selected.has(r)).length
  return (
    <Checkbox
      label={label}
      disabled={!items.length}
      checked={!!count && count === items.length}
      indeterminate={count > 0 && count < items.length}
      onChange={(checked) => selection.toggle(items, checked)}
    />
  )
}
