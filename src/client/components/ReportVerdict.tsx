import { useTranslation } from '@/client/i18n'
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
  const t = useTranslation()
  const Icon = verdictIcons[result.tone]
  const perfect = result.tone === 'success' && passed === total
  return (
    <div className="report-verdict" data-tone={result.tone}>
      <div>
        <span>{latest ? t('report.latest') : t('report.verdict')}</span>
        <strong>
          <Icon size={15} />
          {perfect ? t('report.allPassed') : result.label}
        </strong>
      </div>
      <div className="report-counts">
        <span>{t('common.total', { count: total })}</span>
        <div>
          {result.summary.split(' · ').map((count) => (
            <span key={count}>{count}</span>
          ))}
        </div>
      </div>
    </div>
  )
}
