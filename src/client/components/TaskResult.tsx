import { errorNotice, type Notice } from '@/shared/messages'
import { useTranslation } from '@/client/i18n'
import {
  Button,
  IconRefreshOutlineRegular,
  IconPlayOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { ReportBody } from '@/client/components/ReportBody'
import { PlannedSteps } from '@/client/components/ReportNotes'
import { StepGallery } from '@/client/components/StepEvidence'
import { evidenceSummary, readStepResults } from '@/client/utils/evidence'
import type { TaskResultProps } from '@/types/jobs'

export function TaskResult({
  queue,
  session,
  row,
  report,
  history,
  showStatus = true,
}: TaskResultProps) {
  const t = useTranslation()
  const [busy, setBusy] = useState<'check' | 'run'>()
  const [error, setError] = useState<Notice>('')
  const [checked, setChecked] = useState(false)
  if (!report || !row.task) return <p>{t('task.reportMissing')}</p>
  const unknown = report.status === 'unknown'
  const newer =
    history && history.latest.id !== report.id ? history.latest : undefined
  async function handle(action: 'check' | 'run') {
    if (busy || !report) return
    setBusy(action)
    setError('')
    setChecked(false)
    try {
      if (action === 'run') {
        await queue.rerun(report.batch, report.id)
      } else {
        await queue.recheck(report.batch, report.id)
        setChecked(true)
      }
    } catch (e) {
      setError(errorNotice(e, 'error.taskAction'))
    } finally {
      setBusy(undefined)
    }
  }
  const controls = newer ? (
    <small role="status">
      {t('task.latest')} {t.outcome(newer)}
    </small>
  ) : history?.pending ? (
    <small role="status">
      {t('task.rerunCreated')} {history.pending.slice(0, 8)}
    </small>
  ) : (
    <div className="task-controls">
      {unknown && (
        <Button
          size="sm"
          variant="outline"
          disabled={!!busy}
          icon={<IconRefreshOutlineRegular />}
          title={t('task.reload')}
          onClick={() => void handle('check')}
        >
          {busy === 'check' ? t('task.verifying') : t('task.verify')}
        </Button>
      )}
      {history && (
        <Button
          size="sm"
          variant="primary"
          disabled={!!busy}
          icon={<IconPlayOutlineRegular />}
          title={t('task.rerunHint')}
          onClick={() => void handle('run')}
        >
          {busy === 'run' ? t('common.creating') : t('run.rerun')}
        </Button>
      )}
    </div>
  )
  if (report.status === 'error')
    return (
      <>
        <ReportBody
          report={{ tool: 'Ego Lite', ...report }}
          session={session}
          issueActions={controls}
        />
        {error && <small role="alert">{t.message(error)}</small>}
      </>
    )
  const empty =
    !report.available.length &&
    !report.preconditionBlocked &&
    !report.cleanupIssue &&
    !readStepResults(report.text, report.actions.length).results.size
  return (
    <section className="check-result task-result">
      <header>
        {empty ? (
          <p className="task-text">
            {showStatus && <b>{t.outcome(report)} · </b>}
            {report.text
              ? report.status === 'unknown' || report.status === 'cancelled'
                ? t.record(report.text)
                : report.text
              : t('task.noEvidence')}
          </p>
        ) : (
          <b>
            {showStatus && t.outcome(report) + ' · '}
            {evidenceSummary(report, t).summary}
          </b>
        )}
        {unknown && controls}
      </header>
      {error && <small role="alert">{t.message(error)}</small>}
      {unknown && checked && !busy && !newer && !history?.pending && (
        <small role="status">{t('task.incomplete')}</small>
      )}
      {empty ? (
        <PlannedSteps report={report} />
      ) : (
        <StepGallery
          key={report.id}
          session={session}
          task={row.task}
          id={report.id}
          available={report.available}
          text={report.text}
          systemNote={unknown || report.status === 'cancelled'}
          preconditionBlocked={report.preconditionBlocked}
          cleanupIssue={report.cleanupIssue}
        />
      )}
    </section>
  )
}
