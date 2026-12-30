import {
  Button,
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
  const { page: activePage, origin, navigate } = useProjectRouter()
  const source = exceptions ? 'exceptions' : 'reports'
  const [restored, setRestored] = useState<CaseOrigin>()
  const [jumpId, setJumpId] = useState<string>()
  const returning = origin?.page === source && origin !== restored
  const targetId = jumpId ?? (returning ? origin.reportId : undefined)
  const [query, setQuery] = useState('')
  const [checked, setChecked] = useState(() => new Set<Report>())
  const [message, setMessage] = useState('')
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
      setMessage('')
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
    setMessage('已删除 ' + chosen.length + ' 份报告')
  }
  function changePage(next: number) {
    setPage(next)
    scrollToTop()
  }
  function search(value: string) {
    clearSelection()
    setMessage('')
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
  )
  const pageReports = groups.flatMap((group) => group.visible)
  const onPage = pageReports.filter((r) => checked.has(r)).length
  const navigation = { label: '报告', page, pages, change: changePage }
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
  return (
    <section className="reports-page" hidden={activePage !== source}>
      <header>
        <h2>{exceptions ? '异常报告' : '验收报告'}</h2>
        <Button
          size="sm"
          disabled={loading}
          onClick={() => {
            clearSelection()
            setMessage('')
            void queue.reload()
          }}
        >
          刷新报告
        </Button>
      </header>
      {exceptions && (
        <p>
          按原批次展示最新异常。批量复测只执行本批勾选的可复测用例，批量删除包含跨页勾选的报告。
        </p>
      )}
      <Input
        className="report-search"
        icon={<IconSearchOutlineRegular />}
        aria-label="搜索报告"
        placeholder="搜索标题、用例路径、环境、状态或任务编号"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      {error && <p role="alert">{error}</p>}
      <PageSummary
        {...navigation}
        count={total + ' 个批次'}
        first={first}
        last={last}
        loading={loading}
        clear={query ? () => search('') : undefined}
        message={message}
      />
      {!loading && pageReports.length > 0 && (
        <div className="batch-tools report-delete-tools">
          <ReportCheck
            selection={selection}
            items={pageReports}
            label="本页全选"
          />
          {chosen.length > 0 && (
            <>
              <Button size="sm" onClick={clearSelection}>
                清空选择
              </Button>
              <DeleteButton
                kind="批量删除"
                subject="报告"
                items={chosen.map((r) => ({
                  key: r.id,
                  title: r.title,
                  detail: reportDeleteDetail(r),
                }))}
                offPage={chosen.length - onPage}
                onConfirm={remove}
              />
            </>
          )}
        </div>
      )}
      {!loading && !total && (
        <p>
          {query || exceptions
            ? '没有匹配的报告'
            : '暂无验收报告，执行用例后会自动保存。'}
        </p>
      )}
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
          unit="批"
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
