import { useTranslation } from '@/client/i18n'
import {
  Button,
  IconArchiveOutlineRegular,
  IconCheckOutlineRegular,
  IconRefreshOutlineRegular,
  IconSearchOutlineRegular,
  Input,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useState, useEffect, useMemo, useSyncExternalStore } from 'react'
import { Pagination, PageSummary } from '@/client/components/Pagination'
import { paginateReports } from '@/client/utils/reportPagination'
import { indexRetests } from '@/shared/retests'
import { paths } from '@/client/router/routes'
import { useProjectRouter } from '@/client/router/useProjectRouter'
import { DeleteButton } from '@/client/components/DeleteButton'
import { ListEmptyState } from '@/client/components/ListEmptyState'
import { ReportGroup } from './ReportGroup'
import { ReportCheck, reportDeleteDetail } from './ReportSelection'
import type { Report } from '@/types/reports'
import type { CaseOrigin } from '@/types/ui/routes'
import type { ReportsPageProps, ReportSelection } from '@/types/ui/reports'

export function ReportsPage({
  session,
  queue,
  exceptions,
  scrollToTop,
}: ReportsPageProps) {
  const t = useTranslation()
  const { page: activePage, origin, navigate } = useProjectRouter()
  const source = exceptions ? 'exceptions' : 'reports'
  const [restored, setRestored] = useState<CaseOrigin>()
  const [jumpId, setJumpId] = useState<string>()
  const returning = origin?.page === source && origin !== restored
  const targetId = jumpId ?? (returning ? origin.reportId : undefined)
  const [query, setQuery] = useState('')
  const [checked, setChecked] = useState(() => new Set<Report>())
  const [deleted, setDeleted] = useState(0)
  const message = deleted ? t('report.removed', { count: deleted }) : ''
  const [requested, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const { jobs, reports, error, loading } = useSyncExternalStore(
    queue.subscribe,
    queue.snapshot,
  )
  const index = useMemo(() => indexRetests(jobs, reports), [jobs, reports])
  const ordered = useMemo(
    () => Object.values(reports).sort((a, b) => b.started - a.started),
    [reports],
  )

  // 勾选的是当前报告快照，刷新或出现新的复测时不自动替换为另一份报告。
  const selection: ReportSelection = {
    selected: checked,
    toggle(items, value) {
      setDeleted(0)
      setChecked((old) => {
        const next = new Set(old)
        for (const item of items) {
          if (value) next.add(item)
          else next.delete(item)
        }
        return next
      })
    },
  }
  const chosen = [...checked].filter(
    (r) =>
      reports[r.id] === r &&
      (!exceptions || (index.byReport.get(r.id)?.latest.id ?? r.id) === r.id),
  )
  function clearSelection() {
    setChecked(new Set())
  }
  async function remove() {
    await session.reports.remove(chosen)
    clearSelection()
    await queue.reload()
    setDeleted(chosen.length)
  }
  function changePage(next: number) {
    setPage(next)
    scrollToTop()
  }
  function search(value: string) {
    clearSelection()
    setDeleted(0)
    setQuery(value)
    setPage(1)
  }
  function jump(id: string) {
    clearSelection()
    if (exceptions) {
      navigate(paths.reports, { page: 'reports', reportId: id, expand: true })
    } else {
      setQuery('')
      setJumpId(id)
    }
  }
  const {
    page,
    pages,
    rows: groups,
    first,
    last,
    total,
  } = paginateReports(
    ordered,
    { query, exceptions, requested, size, targetId },
    index,
    t.outcome,
  )
  const showSearch = total > 0 || !!query
  const pageReports = groups.flatMap((group) => group.visible)
  const onPage = pageReports.filter((r) => checked.has(r)).length
  const navigation = {
    label: t('common.report'),
    page,
    pages,
    change: changePage,
  }
  useEffect(() => {
    if (activePage !== source) clearSelection()
  }, [activePage, source])
  useEffect(() => {
    if (activePage !== source || loading) return
    if (page !== requested) setPage(page)
    if (targetId) {
      setRestored(origin)
      setJumpId(undefined)
    }
  }, [activePage, source, targetId, loading, page, requested, origin])

  function renderEmpty() {
    if (query.trim())
      return (
        <ListEmptyState
          badge={<IconSearchOutlineRegular size={16} />}
          title={t('reports.noMatches')}
          description={t('filter.tryAgain')}
          action={t('common.resetFilters')}
          onAction={() => search('')}
        />
      )
    if (exceptions && ordered.length)
      return (
        <ListEmptyState
          badge={<IconCheckOutlineRegular size={16} />}
          title={t('reports.noIssues')}
          description={t('reports.noIssuesHint')}
          action={t('reports.all')}
          onAction={() => navigate(paths.reports)}
        />
      )
    return (
      <ListEmptyState
        badge={<IconArchiveOutlineRegular size={16} />}
        title={exceptions ? t('reports.noIssues') : t('reports.empty')}
        description={
          exceptions ? t('reports.issuesHint') : t('reports.emptyHint')
        }
        action={t('task.choose')}
        onAction={() => navigate(paths.cases)}
      />
    )
  }

  return (
    <section className="reports-page" hidden={activePage !== source}>
      <header>
        <h2>{exceptions ? t('nav.exceptions') : t('nav.reports')}</h2>
        <Button
          variant="outline"
          size="sm"
          icon={<IconRefreshOutlineRegular />}
          disabled={loading}
          onClick={() => {
            clearSelection()
            setDeleted(0)
            void queue.reload()
          }}
        >
          {loading ? t('common.loading') : t('reports.refresh')}
        </Button>
      </header>
      {exceptions && showSearch && <p>{t('reports.hint')}</p>}
      {showSearch && (
        <Input
          className="report-search"
          icon={<IconSearchOutlineRegular />}
          aria-label={t('reports.search')}
          placeholder={t('reports.placeholder')}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      )}
      {error && <p role="alert">{t.message(error)}</p>}
      {(loading || total > 0) && (
        <PageSummary
          {...navigation}
          count={t('common.batches', { count: total })}
          first={first}
          last={last}
          loading={loading}
          clear={query ? () => search('') : undefined}
          message={message}
        />
      )}
      {!loading && pageReports.length > 0 && (
        <div className="batch-tools report-delete-tools">
          <ReportCheck
            selection={selection}
            items={pageReports}
            label={t('common.selectPage')}
          />
          {chosen.length > 0 && (
            <>
              <Button size="sm" onClick={clearSelection}>
                {t('common.clearSelection')}
              </Button>
              <DeleteButton
                kind="bulk"
                subject="report"
                items={chosen.map((r) => ({
                  key: r.id,
                  title: r.title,
                  detail: reportDeleteDetail(r, t.locale),
                }))}
                offPage={chosen.length - onPage}
                onConfirm={remove}
              />
            </>
          )}
        </div>
      )}
      {!loading && !total && message && <p role="status">{message}</p>}
      {!loading && !total && !error && renderEmpty()}
      {groups.map(({ rows, visible }) => (
        <ReportGroup
          key={rows[0].batch}
          rows={rows}
          visible={visible}
          selection={selection}
          exceptions={exceptions}
          session={session}
          queue={queue}
          index={index}
          targetId={targetId}
          expand={!!jumpId || (returning && origin.expand)}
          jump={jump}
        />
      ))}
      {!loading && total > 0 && (
        <Pagination
          {...navigation}
          unit="batches"
          size={size}
          resize={(next) => {
            setSize(next)
            changePage(1)
          }}
        />
      )}
    </section>
  )
}
