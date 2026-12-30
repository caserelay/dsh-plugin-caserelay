import {
  Button,
  Tag,
  IconInfoOutlineRegular,
  IconWarningOutlineRegular,
  IconRefreshOutlineRegular,
  Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { indexRetests } from '@/shared/retests'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import {
  awaitingStop,
  currentRow,
  jobPending,
  jobStartedAt,
  removableJobs,
  runnable,
} from '@/shared/jobs'
import { summarizeOutcomes } from '@/shared/reports'
import { formatBatchTitle } from '@/client/utils/batch'
import { DeleteButton } from '@/client/components/DeleteButton'
import { ExecutionMeta } from '@/client/components/ExecutionMeta'
import { ExecutionTitle } from '@/client/components/ExecutionTitle'
import { PageSummary, Pagination } from '@/client/components/Pagination'
import { paginateTasks } from '@/client/utils/taskPagination'
import { TaskDetails } from '@/client/components/TaskDetails'
import { LiveSteps } from '@/client/components/StepEvidence'
import { useCatalog } from '@/client/hooks/useCases'
import { useProjectRouter } from '@/client/router/useProjectRouter'
import { detailRoute, paths } from '@/client/router/routes'
import type { Job, TaskViewProps, TaskCardProps } from '@/types/jobs'

interface TaskListCardProps extends TaskCardProps {
  historyPage: number
  pageSize: number
  focusOnReturn: boolean
}

function TaskCard({
  job,
  session,
  queue,
  index,
  historyPage,
  pageSize,
  focusOnReturn,
}: TaskListCardProps) {
  const { navigate, origin } = useProjectRouter()
  const { casePaths } = useCatalog()
  const returning = origin?.page === 'tasks' && origin.jobId === job.id
  const previous = useRef<HTMLButtonElement>(null)
  const card = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!focusOnReturn) return
    previous.current?.focus({ preventScroll: true })
    const anchor = previous.current ?? card.current
    anchor?.scrollIntoView({ block: 'center' })
  }, [focusOnReturn])

  function caseLink(
    path: string,
    title: string,
    source: 'title' | 'current' | 'row',
  ) {
    if (!casePaths.has(path))
      return <span title="用例已删除或不可用">{title}</span>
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
          navigate(detailRoute(path), {
            page: 'tasks',
            jobId: job.id,
            rowPath,
            historyPage,
            pageSize,
          })
        }
      >
        {title}
      </button>
    )
  }

  const { scheduled } = queue.snapshot()
  const link = job.rows[0].retest
  const root = link ? index.originals.get(link.batch) : job
  // 单条复测也通过批量队列创建，展示时按原任务区分单条与整组。
  const single = job.kind === 'single' || root?.kind === 'single'
  const singleLabel = job.rerunOf ? '重新执行' : link ? '单条复测' : '单条执行'
  const batchTitle = link ? job.title.replace(/^复测 · /, '') : job.title
  const position = scheduled.indexOf(job.id)
  const active = position >= 0
  const stopping = awaitingStop(job)
  const ended = !jobPending(job)
  const stopped = ended && job.state === 'stopped'
  const rows = runnable(job)
  const target = rows[0].task!
  const started = jobStartedAt(job)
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
  const actions = ended ? (
    <DeleteButton
      kind="任务"
      title={formatBatchTitle(job.title)}
      detail={[
        target.environment.name,
        started === undefined
          ? '未执行'
          : new Date(started).toLocaleString('zh-CN'),
        '#' + job.id.slice(0, 8),
      ].join(' · ')}
      onConfirm={() => queue.remove(job)}
    />
  ) : (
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
      <Button size="sm" onClick={() => void queue.control(job.id, 'stop')}>
        {stopping ? '重试终止' : '终止'}
      </Button>
    </div>
  )
  return (
    <article className="task-card" ref={card}>
      <header>
        <div className="task-heading">
          <div className="task-name">
            <ExecutionTitle title={single ? singleLabel : batchTitle}>
              {single
                ? caseLink(
                    target.path,
                    link ? job.rows[0].title : job.title,
                    'title',
                  )
                : undefined}
            </ExecutionTitle>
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
          <ExecutionMeta
            environment={target.environment.name}
            platform={target.platform}
            timestamp={started}
            batch={{ id: job.id, shortId: job.id.slice(0, 8) }}
            retest={!!link && !single}
          />
        </div>
        {actions}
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
      {(job.note || (!ended && current)) && (
        <div className="task-context" data-warning={!!job.note} role="status">
          {job.note && (
            <span>
              {job.state === 'paused' ? (
                <IconWarningOutlineRegular size={16} aria-hidden="true" />
              ) : (
                <IconInfoOutlineRegular size={16} aria-hidden="true" />
              )}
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
        caseLink={(row, sequence) =>
          caseLink(row.path, `${sequence}. ${row.title}`, 'row')
        }
      />
    </article>
  )
}

export function TasksPage({ queue, session }: TaskViewProps) {
  const { jobs, reports, loading, error } = useSyncExternalStore(
    queue.subscribe,
    queue.snapshot,
  )
  const { navigate, origin } = useProjectRouter()
  const from = origin?.page === 'tasks' ? origin : undefined
  const [requested, setPage] = useState(from?.historyPage ?? 1)
  const [size, setSize] = useState(from?.pageSize ?? 10)
  const [targetId, setTargetId] = useState(from?.jobId)
  const historyStart = useRef<HTMLDivElement>(null)
  const index = useMemo(() => indexRetests(jobs, reports), [jobs, reports])
  const removable = useMemo(() => removableJobs(jobs), [jobs])
  const { pending, rows, page, pages, total, first, last } = paginateTasks(
    jobs,
    requested,
    size,
    targetId,
  )
  useEffect(() => {
    if (loading) return
    if (page !== requested) setPage(page)
    if (targetId) setTargetId(undefined)
  }, [loading, page, requested, targetId])

  function changePage(next: number) {
    setPage(next)
    historyStart.current?.scrollIntoView({ block: 'start' })
  }
  const navigation = { label: '历史任务', page, pages, change: changePage }
  function renderCard(job: Job) {
    return (
      <TaskCard
        index={index}
        key={job.id}
        job={job}
        queue={queue}
        session={session}
        historyPage={page}
        pageSize={size}
        focusOnReturn={targetId === job.id}
      />
    )
  }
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
        <div className="task-controls">
          <DeleteButton
            kind="历史任务"
            count={removable.length}
            kept={jobs.length - removable.length}
            disabled={loading || !removable.length}
            onConfirm={() => queue.remove(removable)}
          />
          <Button
            variant="outline"
            size="sm"
            icon={<IconRefreshOutlineRegular />}
            disabled={loading}
            onClick={() => void queue.reload()}
          >
            {loading ? '正在读取…' : '刷新任务'}
          </Button>
        </div>
      </header>
      {error && <p role="alert">{error}</p>}
      {!pending.length && !total && !loading && !error && (
        <div className="task-empty">
          <p>暂无执行任务</p>
          <Button variant="primary" onClick={() => navigate(paths.cases)}>
            选择用例
          </Button>
        </div>
      )}
      {pending.map(renderCard)}
      {total > 0 && (
        <>
          <div className="task-history" ref={historyStart}>
            <PageSummary
              {...navigation}
              count={'历史任务 · ' + total + ' 条'}
              first={first}
              last={last}
              loading={loading}
            />
          </div>
          {rows.map(renderCard)}
          {!loading && (
            <Pagination
              {...navigation}
              unit="条"
              size={size}
              resize={(next) => {
                setSize(next)
                changePage(1)
              }}
            />
          )}
        </>
      )}
    </section>
  )
}
