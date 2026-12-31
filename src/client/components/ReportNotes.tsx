import { useTranslation } from '@/client/i18n'
import { IconWarningOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { describeExecutionError } from '@/client/utils/evidence'
import type { ReactNode } from 'react'
import type { Report } from '@/types/reports'

export function PlannedSteps({ report }: { report: Report }) {
  const t = useTranslation()
  if (!report.actions.length) return null
  return (
    <details className="planned-steps">
      <summary>{t('report.planned', { count: report.actions.length })}</summary>
      <ol>
        {report.actions.map((action, index) => (
          <li key={index}>
            {action}
            <small>
              {t('steps.expectedPrefix')} {report.expected[index]}
            </small>
          </li>
        ))}
      </ol>
    </details>
  )
}

export function ExecutionIssue({
  report,
  controls,
}: {
  report: Report
  controls?: ReactNode
}) {
  const t = useTranslation()
  const { title, detail } = describeExecutionError(report.text, t)
  return (
    <div className="report-issue">
      <IconWarningOutlineRegular size={16} aria-hidden="true" />
      <div>
        <div className="issue-message">
          <strong>{title}</strong>
          <span>{t('issue.noResult')}</span>
          {controls}
        </div>
        {detail && (
          <details>
            <summary>{t('issue.details')}</summary>
            {report.tool && (
              <small>
                {t('issue.tool')} {report.tool}
              </small>
            )}
            <code>{detail}</code>
          </details>
        )}
        <PlannedSteps report={report} />
      </div>
    </div>
  )
}
