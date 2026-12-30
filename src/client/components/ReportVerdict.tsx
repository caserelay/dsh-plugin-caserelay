import {
  IconCheckCircleFillRegular,
  IconClockOutlineRegular,
  IconCloseCircleFillRegular,
  IconInfoOutlineRegular,
  IconWarningTriangleOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { acceptanceOverview } from '@/shared/retests'

const verdictIcons = {
  success: IconCheckCircleFillRegular,
  danger: IconCloseCircleFillRegular,
  warning: IconWarningTriangleOutlineRegular,
  neutral: IconClockOutlineRegular,
  info: IconInfoOutlineRegular,
}

export function ReportVerdict({
  overview: { result, passed, total },
  latest,
}: {
  overview: ReturnType<typeof acceptanceOverview>
  latest: boolean
}) {
  const Icon = verdictIcons[result.tone]
  const perfect = result.tone === 'success' && passed === total
  return (
    <div className="report-verdict" data-tone={result.tone}>
      <div>
        <span>{latest ? '最新结论' : '批次结论'}</span>
        <strong>
          <Icon size={15} />
          {perfect ? '全部通过' : result.label}
        </strong>
      </div>
      <div className="report-counts">
        <span>共 {total} 条</span>
        <div>
          {result.summary.split(' · ').map((count) => (
            <span key={count}>{count}</span>
          ))}
        </div>
      </div>
    </div>
  )
}
