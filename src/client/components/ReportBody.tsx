import { Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { StepGallery } from '@/client/components/StepEvidence'
import { outcomeLabel } from '@/shared/reports'
import { evidenceSummary } from '@/client/utils/evidence'
import type { Report } from '@/types/reports'
import type { ReportBodyProps } from '@/types/ui/reports'

const reportTones = {
  passed: 'success',
  flaky: 'warning',
  failed: 'danger',
  blocked: 'warning',
  unknown: 'warning',
  cancelled: 'neutral',
} as const

export function ReportStatus({ report }: { report: Report }) {
  return <Tag tone={reportTones[report.status]}>{outcomeLabel(report)}</Tag>
}

export function ReportBody({ report, session }: ReportBodyProps) {
  const { id, available, actions, expected, text } = report
  if (!actions.length)
    return (
      <div className="report-body">
        {report.tool} · {text || outcomeLabel(report)}
      </div>
    )
  const { summary, missing } = evidenceSummary(report)
  return (
    <div className="report-body">
      <StepGallery
        task={{ actions, count: actions.length, expected }}
        session={session}
        id={id}
        text={text}
        preconditionBlocked={report.preconditionBlocked}
        cleanupIssue={report.cleanupIssue}
        available={available}
      />
      <footer className="report-meta">
        <span>
          任务编号 <code>{id}</code>
        </span>
        <span>{summary}</span>
        {missing.length > 0 && (
          <span role="alert">缺少截图的步骤 {missing.join('、')}</span>
        )}
      </footer>
    </div>
  )
}
