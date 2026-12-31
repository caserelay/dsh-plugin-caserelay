import { useTranslation } from '@/client/i18n'
import { Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { ExecutionIssue } from '@/client/components/ReportNotes'
import { StepGallery } from '@/client/components/StepEvidence'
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
  const t = useTranslation()
  return <Tag tone={reportTones[report.status]}>{t.outcome(report)}</Tag>
}

function ReportInfo({ report }: { report: Report }) {
  const t = useTranslation()
  const { tool, duration, attempts, testLocation, reportUrl } = report
  return (
    <div className="report-info">
      {tool && <span>{tool}</span>}
      {testLocation && <code>{testLocation}</code>}
      {attempts !== undefined && (
        <span>{t('report.attempts', { count: attempts })}</span>
      )}
      {duration !== undefined && (
        <span>
          {attempts && attempts > 1
            ? t('report.lastDuration')
            : t('report.duration')}{' '}
          {duration >= 1000
            ? (duration / 1000).toFixed(2) + ' s'
            : duration + ' ms'}
        </span>
      )}
      {reportUrl &&
        (/^https?:\/\//i.test(reportUrl) ? (
          <a href={reportUrl} target="_blank" rel="noopener noreferrer">
            {t('report.original')}
          </a>
        ) : (
          <span>
            {t('report.hubPath')} <code>{reportUrl}</code>
          </span>
        ))}
    </div>
  )
}

export function ReportBody({ report, session, issueActions }: ReportBodyProps) {
  const t = useTranslation()
  const { id, available, actions, expected, text } = report
  const issue = report.source !== 'script' && report.status === 'error' && (
    <ExecutionIssue report={report} controls={issueActions} />
  )
  if (issue && (!available.length || !actions.length))
    return (
      <>
        {issue}
        {report.reportUrl && <ReportInfo report={report} />}
      </>
    )
  if (!actions.length)
    return (
      <div className="report-note">
        <ReportInfo report={report} />
        <div>
          {(report.source !== 'script' &&
          (report.status === 'unknown' || report.status === 'cancelled')
            ? t.record(text)
            : text) || t.outcome(report)}
        </div>
        {report.actualResult && report.actualResult !== text && (
          <div>{report.actualResult}</div>
        )}
        {report.evidence && <small>{report.evidence}</small>}
      </div>
    )
  const { summary, missing } = evidenceSummary(report, t)
  return (
    <>
      {issue}
      <div className="report-body">
        {(report.source === 'script' ||
          report.reportUrl ||
          report.duration !== undefined) && <ReportInfo report={report} />}
        <StepGallery
          task={{ actions, count: actions.length, expected }}
          session={session}
          id={id}
          text={issue ? '' : text}
          systemNote={
            report.source !== 'script' &&
            (report.status === 'unknown' || report.status === 'cancelled')
          }
          preconditionBlocked={report.preconditionBlocked}
          cleanupIssue={report.cleanupIssue}
          available={available}
        />
        <footer className="report-meta">
          {report.source !== 'script' && (
            <span>
              {t('report.taskId')} <code>{id}</code>
            </span>
          )}
          <span>{summary}</span>
          {report.source !== 'script' && !issue && missing.length > 0 && (
            <span role="alert">
              {t('report.missing')}{' '}
              {missing.join(t.locale === 'zh-CN' ? '、' : ', ')}
            </span>
          )}
        </footer>
      </div>
    </>
  )
}
