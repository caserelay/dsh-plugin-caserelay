import { originalText } from '@/shared/messages'
import { useTranslation } from '@/client/i18n'
import {
  Button,
  Tag,
  IconInfoOutlineRegular,
  IconPlayOutlineRegular,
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
import { ListEmptyState } from '@/client/components/ListEmptyState'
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
  const t = useTranslation()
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
      return <span title={t('case.missing')}>{title}</span>
    // 执行中的用例可能已切换，返回时始终按原路径定位到明细。
    const rowPath = source === 'title' ? undefined : path
    const restore =
      source !== 'current' && returning && origin.rowPath === rowPath
    return (
      <button
        type="button"
        className="case-title-link"
        ref={restore ? previous : undefined}
        title={t('case.viewDetails')}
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
  const singleLabel = originalText(
    job.rerunOf ? 'run.rerun' : link ? 'run.singleRetest' : 'run.single',
  )
  const prefix = originalText('retest.start') + ' · '
  const batchTitle =
    link && job.title.startsWith(prefix)
      ? job.title.slice(prefix.length)
      : job.title
  const position = scheduled.indexOf(job.id)
  const active = position >= 0
  const stopping = awaitingStop(job)
  const ended = !jobPending(job)
  const stopped = ended && job.state === 'stopped'
  const rows = runnable(job)
  const target = rows[0].task!
  const started = jobStartedAt(job)
  const { completed, summary, tone } = summarizeOutcomes(rows, stopped, t)
  const skipped = job.rows.length - rows.length
  const current = currentRow(job)
  const status = stopping
    ? t('status.stopping')
    : stopped
      ? t('task.stopped')
      : ended
        ? t('task.ended')
        : job.state === 'paused'
          ? current?.run && !job.note
            ? t('task.pausing')
            : t('task.paused')
          : !active
            ? t('task.recovery')
            : position
              ? t('task.queued')
              : t('status.running')
  const actions = ended ? (
    <DeleteButton
      kind="task"
      title={t.batch(formatBatchTitle(job.title))}
      detail={[
        target.environment.name,
        started === undefined
          ? t('status.notRun')
          : new Date(started).toLocaleString(t.locale),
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
          {t('task.pause')}
        </Button>
      ) : (
        <Button
          variant="primary"
          size="sm"
          onClick={() => void queue.control(job.id, 'resume')}
        >
          {job.state === 'paused' ? t('task.resume') : t('task.restore')}
        </Button>
      )}
      <Button size="sm" onClick={() => void queue.control(job.id, 'stop')}>
        {stopping ? t('task.retryStop') : t('task.stop')}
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
            {t('task.processed')} {completed} / {rows.length}
          </b>
          <span>
            {summary}
            {skipped > 0 && ' · ' + t('status.skipped') + ' ' + skipped}
          </span>
        </div>
        <progress
          aria-label={t('task.progress')}
          aria-valuetext={
            t('task.processed') +
            ' ' +
            completed +
            ' / ' +
            rows.length +
            ' · ' +
            summary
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
              {t.record(job.note)}
            </span>
          )}
          {!ended && current && (
            <span>
              {current.run
                ? t('status.sent')
                : active
                  ? t('task.preparing')
                  : t('task.next')}
              {caseLink(current.path, current.title, 'current')}
            </span>
          )}
          {!ended && current && !active && !job.note && (
            <small>
              {current.run ? t('task.verifyPrevious') : t('task.continue')}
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
          label={stopping ? t('task.waitStop') : t('task.waitResult')}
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
  const t = useTranslation()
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
  const navigation = {
    label: t('task.history'),
    page,
    pages,
    change: changePage,
  }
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
          {t('task.title')}
          {!!pending.length && (
            <Tooltip
              label={t('task.help')}
              side="bottom"
              maxWidth={300}
              portal
              openOnClick
            >
              <button
                type="button"
                className="field-help"
                aria-label={t('task.actions')}
              >
                <IconInfoOutlineRegular size={16} />
              </button>
            </Tooltip>
          )}
        </h2>
        <div className="task-controls">
          {jobs.length > 0 && (
            <DeleteButton
              kind="history"
              count={removable.length}
              kept={jobs.length - removable.length}
              disabled={loading || !removable.length}
              onConfirm={() => queue.remove(removable)}
            />
          )}
          <Button
            variant="outline"
            size="sm"
            icon={<IconRefreshOutlineRegular />}
            disabled={loading}
            onClick={() => void queue.reload()}
          >
            {loading ? t('common.loading') : t('task.refresh')}
          </Button>
        </div>
      </header>
      {error && <p role="alert">{t.message(error)}</p>}
      {!jobs.length && !loading && !error && (
        <ListEmptyState
          badge={<IconPlayOutlineRegular size={16} />}
          title={t('task.empty')}
          description={t('task.emptyHint')}
          action={t('task.choose')}
          onAction={() => navigate(paths.cases)}
        />
      )}
      {pending.map(renderCard)}
      {total > 0 && (
        <>
          <div className="task-history" ref={historyStart}>
            <PageSummary
              {...navigation}
              count={t('task.historyCount', { count: total })}
              first={first}
              last={last}
              loading={loading}
            />
          </div>
          {rows.map(renderCard)}
          {!loading && (
            <Pagination
              {...navigation}
              unit="items"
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
