import { useState, useSyncExternalStore } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { Disclosure } from '@/client/components/Disclosure'
import { TaskResult } from '@/client/components/TaskResult'
import { LiveSteps } from '@/client/components/StepEvidence'
import { acceptancePrompt } from '@/client/dsh/acceptance'
import { sameTarget } from '@/client/tasks/queue'
import { useProjectRouter } from '@/client/router/useProjectRouter'
import { paths } from '@/client/router/routes'
import type { CaseExecutionProps } from '@/types/jobs'

export function CaseExecution({ session, queue, task }: CaseExecutionProps) {
  const { navigate } = useProjectRouter()
  const [busy, setBusy] = useState(false)
  const { jobs, loading, scheduled, reports, error } = useSyncExternalStore(
    queue.subscribe,
    queue.snapshot,
  )
  const job = jobs.find(
    (j) =>
      (j.kind === 'single' ||
        (j.rows.length === 1 &&
          (j.state === 'running' || j.state === 'paused'))) &&
      sameTarget(j.rows[0].task!, task),
  )
  const row = job?.rows[0]
  const pending = job && (job.state === 'running' || job.state === 'paused')
  const title = task.title || task.path
  async function start() {
    setBusy(true)
    try {
      await queue.start(title, 'single', [{ title, path: task.path, task }])
    } catch {
      /* Queue errors are shown inline. */
    } finally {
      setBusy(false)
    }
  }
  return (
    <aside>
      <Disclosure title="查看发送内容">
        <p>{acceptancePrompt(row?.run?.id || '本次任务编号', task)}</p>
      </Disclosure>
      <div className="task-controls">
        <Button
          variant="primary"
          disabled={busy || loading || !!pending}
          onClick={start}
        >
          {pending
            ? scheduled.includes(job.id)
              ? '执行中…'
              : '等待继续'
            : job
              ? '重新执行'
              : '执行用例'}
        </Button>
        <Button onClick={() => navigate(paths.tasks)}>任务中心</Button>
      </div>
      {error && <p role="alert">{error}</p>}
      {job?.note && <p>{job.note}</p>}
      {pending && row?.run && (
        <LiveSteps
          key={row.run.id}
          session={session}
          task={task}
          id={row.run.id}
          started={row.run.started}
          label="等待回执"
        />
      )}
      {row?.status && row.run && (
        <TaskResult
          queue={queue}
          session={session}
          row={row}
          report={reports[row.run.id]}
        />
      )}
    </aside>
  )
}
