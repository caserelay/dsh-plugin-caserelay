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
import { ReportGroup } from './ReportGroup'
import type { CaseOrigin } from '@/types/ui/routes'
import type { ReportsPageProps } from '@/types/ui/reports'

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

  function changePage(next: number) {
    setPage(next)
    scrollToTop()
  }
  function search(value: string) {
    setQuery(value)
    setPage(1)
  }
  function jump(id: string) {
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
  const navigation = { label: '报告', page, pages, change: changePage }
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
          onClick={() => void queue.reload()}
        >
          刷新报告
        </Button>
      </header>
      {exceptions && (
        <p>
          按原批次展示最新异常。可勾选同一批次中失败或阻塞的用例复测，历史记录保留在验收报告中。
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
      />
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
