import { Button, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { currentRow, jobPrompt, runnable } from '@/shared/jobs'
import { outcomes, summarizeOutcomes } from '@/shared/reports'
import { ReportStatus } from '@/client/components/ReportBody'
import { Disclosure } from '@/client/components/Disclosure'
import { RulePreview } from '@/client/components/RulePreview'
import { LiveSteps } from '@/client/components/StepEvidence'
import { TaskResult } from '@/client/components/TaskResult'
import { useProjectRouter } from '@/client/router/useProjectRouter'
import { detailRoute, paths } from '@/client/router/routes'
import type { TaskViewProps, TaskCardProps } from '@/types/jobs'

function TaskCard({ job, session, queue }: TaskCardProps) {
  const { navigate, origin } = useProjectRouter()
  const returning = origin?.page === 'tasks' && origin.jobId === job.id
  const previous = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!returning) return
    previous.current?.focus({ preventScroll: true })
    previous.current?.scrollIntoView({ block: 'center' })
  }, [returning])

  function caseLink(
    path: string,
    title: string,
    source: 'title' | 'current' | 'row',
  ) {
    // 执行中的用例可能已切换，返回时始终按原路径定位到明细。
    const rowPath = source === 'title' ? undefined : path
    const restore =
      source !== 'current' && returning && origin.rowPath === rowPath
    return (
      <button
        type="button"
        className="case-title-link"
        ref={restore ? previous : undefined}
        title="查看用例详情"
        onClick={() =>
          navigate(detailRoute(path), { page: 'tasks', jobId: job.id, rowPath })
        }
      >
        {title}
      </button>
    )
  }

  const { reports, scheduled } = queue.snapshot()
  const position = scheduled.indexOf(job.id)
  const active = position >= 0
  const stopped = job.state === 'stopped'
  const ended = stopped || job.state === 'finished'
  const rows = runnable(job)
  const target = rows[0].task!
  const { completed, summary, tone } = summarizeOutcomes(rows, stopped)
  const skipped = job.rows.length - rows.length
  const current = currentRow(job)
  const extraPrompt = jobPrompt(job)
  const status = stopped
    ? '已终止'
    : ended
      ? '已结束'
      : job.state === 'paused'
        ? current?.run && !job.note
          ? '暂停中'
          : '已暂停'
        : !active
          ? '待恢复'
          : position
            ? '排队中'
            : '执行中'
  return (
    <article className="task-card">
      <header>
        <div className="task-name">
          <Tag tone={ended ? tone : 'info'}>{status}</Tag>
          {job.kind === 'single' ? (
            caseLink(target.path, job.title, 'title')
          ) : (
            <b>{job.title}</b>
          )}
        </div>
        {!ended && (
          <div className="task-controls">
            {active ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void queue.control(job.id, 'pause')}
              >
                暂停
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                onClick={() => void queue.control(job.id, 'resume')}
              >
                {job.state === 'paused' ? '继续' : '恢复执行'}
              </Button>
            )}
            <Button
              size="sm"
              onClick={() => void queue.control(job.id, 'stop')}
            >
              终止
            </Button>
          </div>
        )}
      </header>
      <small>
        {job.kind === 'single' ? '单条' : '批量'} · {target.environment.name} ·{' '}
        {target.platform.toUpperCase()} ·{' '}
        {new Date(job.created).toLocaleString()} · {job.id.slice(0, 8)}
      </small>
      <div className="task-summary" aria-live="polite">
        <b>
          已处理 {completed} / {rows.length}
        </b>
        <span>
          {summary}
          {skipped > 0 && ' · 跳过 ' + skipped}
        </span>
      </div>
      <progress
        aria-label="用例处理进度"
        aria-valuetext={
          '已处理 ' + completed + ' / ' + rows.length + '，' + summary
        }
        data-tone={tone}
        value={completed}
        max={rows.length}
      />
      {job.note && <p role="status">{job.note}</p>}
      {Object.entries(job.rules ?? {}).map(([folder, rule]) => (
        <RulePreview key={folder} folder={folder} rule={rule} />
      ))}
      {extraPrompt && (
        <Disclosure title="查看追加提示词">
          <p className="task-text">{extraPrompt}</p>
        </Disclosure>
      )}
      {!ended && current && (
        <>
          <p>
            {current.run ? '已提交' : active ? '准备执行' : '下一条'} ·{' '}
            {caseLink(current.path, current.title, 'current')}
          </p>
          {current.run && current.task && (
            <LiveSteps
              session={session}
              id={current.run.id}
              key={current.run.id}
              task={current.task}
              started={current.run.started}
              label="等待回执"
            />
          )}
          {!active && !job.note && (
            <small>
              {current.run
                ? '正在核对原回执，继续时不会重复提交。'
                : '继续后从首条未执行的用例开始。'}
            </small>
          )}
        </>
      )}
      <Disclosure
        title={'用例明细（' + job.rows.length + '）'}
        defaultOpen={returning && !!origin.rowPath}
      >
        {job.rows.map((row) => (
          <div className="task-item" key={row.path}>
            <div className="task-summary">
              {caseLink(row.path, row.title, 'row')}
              <span>
                {row.run && reports[row.run.id] ? (
                  <ReportStatus report={reports[row.run.id]} />
                ) : row.status ? (
                  outcomes[row.status]
                ) : row.reason ? (
                  '跳过 · ' + row.reason
                ) : row.run ? (
                  '已提交'
                ) : stopped ? (
                  '未执行'
                ) : (
                  '待执行'
                )}
              </span>
            </div>
            <small>{row.path}</small>
            {row.status && row.run && (
              <Disclosure title="查看结果与截图">
                <TaskResult
                  queue={queue}
                  session={session}
                  row={row}
                  report={reports[row.run.id]}
                />
              </Disclosure>
            )}
          </div>
        ))}
      </Disclosure>
    </article>
  )
}

export function TasksPage({ queue, session }: TaskViewProps) {
  const { jobs, loading, error } = useSyncExternalStore(
    queue.subscribe,
    queue.snapshot,
  )
  const { navigate } = useProjectRouter()
  const pending = jobs.filter(
    (j) => j.state === 'paused' || j.state === 'running',
  )
  const history = jobs.filter(
    (j) => j.state === 'stopped' || j.state === 'finished',
  )
  return (
    <section className="task-center">
      <header>
        <h2>执行任务</h2>
        <Button
          variant="outline"
          size="sm"
          disabled={loading}
          onClick={() => void queue.reload()}
        >
          {loading ? '正在读取…' : '刷新任务'}
        </Button>
      </header>
      {error && <p role="alert">{error}</p>}
      {!jobs.length && !loading && !error && (
        <div className="task-empty">
          <p>暂无执行任务</p>
          <Button variant="primary" onClick={() => navigate(paths.cases)}>
            选择用例
          </Button>
        </div>
      )}
      {!!pending.length && (
        <p>
          暂停会让当前用例跑完。终止会停止后续派发，并尝试中断当前用例。关闭面板后，请在这里恢复执行。
        </p>
      )}
      {[...pending, ...history].map((job) => (
        <TaskCard key={job.id} job={job} queue={queue} session={session} />
      ))}
    </section>
  )
}
