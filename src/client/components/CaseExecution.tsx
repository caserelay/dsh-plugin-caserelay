import { errorNotice, type Notice } from '@/shared/messages'
import { useTranslation } from '@/client/i18n'
import { RulePicker, useAdditionalRules } from './RulePicker'
import { startPlans } from '@/client/utils/batch'
import { mergeRules } from '@/shared/rules'
import { useState, useSyncExternalStore } from 'react'
import {
  Button,
  IconPlayOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { ExecutionPrompt } from '@/client/components/ExecutionPrompt'
import { LiveSteps } from '@/client/components/StepEvidence'
import { awaitingStop, jobPending, jobPrompt, jobTask } from '@/shared/jobs'
import { sameTarget } from '@/client/tasks/queue'
import { RunActions } from './RunOptions'
import type { CaseExecutionProps } from '@/types/jobs'

export function CaseExecution({
  session,
  queue,
  tasks: base,
}: CaseExecutionProps) {
  const t = useTranslation()
  const { picker, invalid, extra } = useAdditionalRules()
  const tasks = base.map((task) => ({
    ...task,
    rules: mergeRules(task.rules, extra),
  }))
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState('')
  const [startError, setStartError] = useState<Notice>('')
  const { jobs, loading, scheduled, error } = useSyncExternalStore(
    queue.subscribe,
    queue.snapshot,
  )
  const matches = jobs.filter(
    (j) =>
      (j.kind === 'single' || (j.rows.length === 1 && jobPending(j))) &&
      tasks.some((task) => sameTarget(jobTask(j, j.rows[0].task!), task)),
  )
  const pending =
    matches.find((j) => j.id === scheduled[0]) ?? matches.find(jobPending)
  const row = pending?.rows[0]
  const disabled = invalid || !tasks.length || busy || loading || !!pending
  const active =
    pending && row?.task
      ? { ...jobTask(pending, row.task), batch: { id: pending.id, total: 1 } }
      : undefined
  async function start() {
    if (disabled) return
    const title = tasks[0].title || tasks[0].path
    setBusy(true)
    setStartError('')
    try {
      await startPlans(
        queue,
        title,
        'single',
        tasks.map((task) => [{ title, path: task.path, task }]),
        draft,
      )
      setDraft('')
    } catch (e) {
      setStartError(errorNotice(e, 'error.start'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      {!pending && <RulePicker {...picker} />}
      <ExecutionPrompt
        value={pending ? (jobPrompt(pending) ?? '') : draft}
        onChange={setDraft}
        disabled={disabled}
        tasks={active ? [active] : tasks}
        runId={row?.run?.id}
      />
      <RunActions>
        <Button
          variant="primary"
          icon={<IconPlayOutlineRegular />}
          disabled={disabled}
          onClick={start}
        >
          {active &&
            tasks.length > 1 &&
            t(
              active.platform === 'pc' ? 'platform.desktop' : 'platform.mobile',
            ) + ' · '}
          {pending
            ? awaitingStop(pending)
              ? t('task.stopping')
              : scheduled.includes(pending.id)
                ? t('run.running')
                : t('task.waitContinue')
            : matches.length
              ? t('run.rerun')
              : t('run.start')}
        </Button>
      </RunActions>
      {(startError || error) && (
        <p role="alert">{t.message(startError || error)}</p>
      )}
      {pending?.note && <p>{t.record(pending.note)}</p>}
      {active && row?.run && (
        <LiveSteps
          key={row.run.id}
          session={session}
          task={active}
          id={row.run.id}
          started={row.run.started}
          label={
            pending && awaitingStop(pending)
              ? t('task.waitStop')
              : t('task.waitResult')
          }
        />
      )}
    </>
  )
}
