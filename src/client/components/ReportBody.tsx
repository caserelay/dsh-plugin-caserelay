import { Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { ExecutionIssue } from '@/client/components/ReportNotes'
import { StepGallery } from '@/client/components/StepEvidence'
import { outcomeLabel } from '@/shared/reports'
import { evidenceSummary } from '@/client/utils/evidence'
import type { Report } from '@/types/reports'
import type { ReportBodyProps } from '@/types/ui/reports'

const reportTones = {
  passed: 'success',
  flaky: 'warning',
  failed: 'danger',
  error: 'warning',
  blocked: 'warning',
  unknown: 'warning',
  cancelled: 'neutral',
} as const

export function ReportStatus({ report }: { report: Report }) {
  return <Tag tone={reportTones[report.status]}>{outcomeLabel(report)}</Tag>
}

export function ReportBody({ report, session, issueActions }: ReportBodyProps) {
  const { id, available, actions, expected, text } = report
  const issue = report.status === 'error' && (
    <ExecutionIssue report={report} controls={issueActions} />
  )
  if (issue && (!available.length || !actions.length)) return issue
  if (!actions.length)
    return (
      <div className="report-note">
        {report.tool && <small>执行工具 · {report.tool}</small>}
        <div>{text || outcomeLabel(report)}</div>
      </div>
    )
  const { summary, missing } = evidenceSummary(report)
  return (
    <>
      {issue}
      <div className="report-body">
        <StepGallery
          task={{ actions, count: actions.length, expected }}
          session={session}
          id={id}
          text={issue ? '' : text}
          preconditionBlocked={report.preconditionBlocked}
          cleanupIssue={report.cleanupIssue}
          available={available}
        />
        <footer className="report-meta">
          <span>
            任务编号 <code>{id}</code>
          </span>
          <span>{summary}</span>
          {!issue && missing.length > 0 && (
            <span role="alert">缺少截图的步骤 {missing.join('、')}</span>
          )}
        </footer>
      </div>
    </>
  )
}
