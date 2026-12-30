import {
  Button,
  Tag,
  IconInfoOutlineRegular,
  IconRefreshOutlineRegular,
  Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { acceptanceResult, indexRetests } from '@/shared/retests'
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { awaitingStop, currentRow, jobPending, runnable } from '@/shared/jobs'
import { summarizeOutcomes } from '@/shared/reports'
import { formatBatchTitle } from '@/client/utils/batch'
import { TaskDetails } from '@/client/components/TaskDetails'
import { LiveSteps } from '@/client/components/StepEvidence'
import { useProjectRouter } from '@/client/router/useProjectRouter'
import { detailRoute, paths } from '@/client/router/routes'
import type { TaskViewProps, TaskCardProps } from '@/types/jobs'

function TaskCard({ job, session, queue, index }: TaskCardProps) {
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

  const { scheduled } = queue.snapshot()
  const link = job.rows[0].retest
  const root = link ? index.originals.get(link.batch) : job
  const related =
    link?.original ??
    job.rows.find(
      (row) =>
        row.run && (index.byReport.get(row.run.id)?.attempts.length ?? 0) > 1,
    )?.run?.id
  const currentResult = root && related && acceptanceResult(root, index)
  const position = scheduled.indexOf(job.id)
  const active = position >= 0
  const stopping = awaitingStop(job)
  const ended = !jobPending(job)
  const stopped = ended && job.state === 'stopped'
  const rows = runnable(job)
  const target = rows[0].task!
  const { completed, summary, tone } = summarizeOutcomes(rows, stopped)
  const skipped = job.rows.length - rows.length
  const current = currentRow(job)
  const status = stopping
    ? '终止中'
    : stopped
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
        <div className="task-heading">
          <div className="task-name">
            {job.kind === 'single' ? (
              caseLink(target.path, job.title, 'title')
            ) : (
              <b>{formatBatchTitle(job.title)}</b>
            )}
            <Tag
              tone={
                ended
                  ? tone
                  : stopping || job.state === 'paused'
                    ? 'warning'
                    : 'info'
              }
            >
              {status}
            </Tag>
          </div>
          <div className="task-meta">
            <span>
              {job.kind === 'single' ? '单条' : '批量'} ·{' '}
              {target.environment.name} · {target.platform.toUpperCase()}
            </span>
            <span>{new Date(job.created).toLocaleString()}</span>
            <code title={job.id}>#{job.id.slice(0, 8)}</code>
          </div>
        </div>
        {!ended && (
          <div className="task-controls">
            {stopping ? null : active ? (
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
              {stopping ? '重试终止' : '终止'}
            </Button>
          </div>
        )}
      </header>
      <div className="task-progress">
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
      </div>
      {currentResult && related && (
        <div className="task-summary">
          <span>
            整单结论 <Tag tone={currentResult.tone}>{currentResult.label}</Tag>{' '}
            · {currentResult.summary}
          </span>
          <button
            type="button"
            className="case-title-link"
            onClick={() =>
              navigate(paths.reports, {
                page: 'reports',
                reportId: related,
                expand: true,
              })
            }
          >
            查看原批次
          </button>
        </div>
      )}
      {(job.note || (!ended && current)) && (
        <div className="task-context" data-warning={!!job.note} role="status">
          {job.note && (
            <span>
              <IconInfoOutlineRegular size={16} />
              {job.note}
            </span>
          )}
          {!ended && current && (
            <span>
              {current.run ? '已提交' : active ? '准备执行' : '下一条'}
              {caseLink(current.path, current.title, 'current')}
            </span>
          )}
          {!ended && current && !active && !job.note && (
            <small>
              {current.run
                ? '正在核对原回执，继续时不会重复提交。'
                : '继续后从首条未执行的用例开始。'}
            </small>
          )}
        </div>
      )}
      {!ended && current?.run && current.task && (
        <LiveSteps
          session={session}
          id={current.run.id}
          key={current.run.id}
          task={current.task}
          started={current.run.started}
          label={stopping ? '等待终止确认' : '等待回执'}
        />
      )}
      <TaskDetails
        index={index}
        job={job}
        queue={queue}
        session={session}
        defaultOpen={job.state === 'paused' || (returning && !!origin.rowPath)}
        caseLink={(row) => caseLink(row.path, row.title, 'row')}
      />
    </article>
  )
}

export function TasksPage({ queue, session }: TaskViewProps) {
  const { jobs, reports, loading, error } = useSyncExternalStore(
    queue.subscribe,
    queue.snapshot,
  )
  const { navigate } = useProjectRouter()
  const index = useMemo(() => indexRetests(jobs, reports), [jobs, reports])
  const pending = jobs.filter(jobPending)
  const history = jobs.filter((j) => !jobPending(j))
  return (
    <section className="task-center">
      <header>
        <h2>
          执行任务
          {!!pending.length && (
            <Tooltip
              label="暂停会让当前用例跑完。终止会停止后续派发，中断当前用例或撤回排队中的请求。未收到确认时可重试终止。"
              side="bottom"
              maxWidth={300}
              portal
              openOnClick
            >
              <button
                type="button"
                className="field-help"
                aria-label="任务操作说明"
              >
                <IconInfoOutlineRegular size={16} />
              </button>
            </Tooltip>
          )}
        </h2>
        <Button
          variant="outline"
          size="sm"
          icon={<IconRefreshOutlineRegular />}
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
      {[...pending, ...history].map((job) => (
        <TaskCard
          index={index}
          key={job.id}
          job={job}
          queue={queue}
          session={session}
        />
      ))}
    </section>
  )
}
