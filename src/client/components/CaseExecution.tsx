import { RulePicker, useAdditionalRules } from './RulePicker'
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
  task: base,
}: CaseExecutionProps) {
  const { picker, invalid, extra } = useAdditionalRules()
  const task = base && { ...base, rules: mergeRules(base.rules, extra) }
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState('')
  const { jobs, loading, scheduled, error } = useSyncExternalStore(
    queue.subscribe,
    queue.snapshot,
  )
  const job =
    task &&
    jobs.find(
      (j) =>
        (j.kind === 'single' || (j.rows.length === 1 && jobPending(j))) &&
        sameTarget(jobTask(j, j.rows[0].task!), task),
    )
  const row = job?.rows[0]
  const pending = job && jobPending(job)
  const disabled = invalid || !task || busy || loading || !!pending
  const preview =
    pending && row?.task
      ? { ...jobTask(job, row.task), batch: { id: job.id, total: 1 } }
      : task
  async function start() {
    if (!task || disabled) return
    const title = task.title || task.path
    setBusy(true)
    try {
      await queue.start(
        title,
        'single',
        [{ title, path: task.path, task }],
        draft,
      )
      setDraft('')
    } catch {
      /* Queue errors are shown inline. */
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      {!pending && <RulePicker {...picker} />}
      <ExecutionPrompt
        value={pending ? (jobPrompt(job) ?? '') : draft}
        onChange={setDraft}
        disabled={disabled}
        task={preview}
        runId={pending ? row?.run?.id : undefined}
      />
      <RunActions>
        <Button
          variant="primary"
          icon={<IconPlayOutlineRegular />}
          disabled={disabled}
          onClick={start}
        >
          {pending
            ? awaitingStop(job)
              ? '终止中…'
              : scheduled.includes(job.id)
                ? '执行中…'
                : '等待继续'
            : job
              ? '重新执行'
              : '执行用例'}
        </Button>
      </RunActions>
      {error && <p role="alert">{error}</p>}
      {pending && job.note && <p>{job.note}</p>}
      {task && pending && row?.run && (
        <LiveSteps
          key={row.run.id}
          session={session}
          task={task}
          id={row.run.id}
          started={row.run.started}
          label={awaitingStop(job) ? '等待终止确认' : '等待回执'}
        />
      )}
    </>
  )
}
