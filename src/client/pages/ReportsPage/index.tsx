import {
  Button,
  IconChevronDownOutlineRegular,
  IconChevronUpOutlineRegular,
  IconRefreshOutlineRegular,
  IconSearchOutlineRegular,
  Input,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useState, useEffect, useRef } from 'react'
import { summarizeOutcomes } from '@/shared/reports'
import { Pagination, PageSummary } from '@/client/components/Pagination'
import { paginateReports } from '@/client/utils/reportPagination'
import { ReportBody, ReportStatus } from '@/client/components/ReportBody'
import { detailRoute } from '@/client/router/routes'
import { useProjectRouter } from '@/client/router/useProjectRouter'
import type { Report } from '@/types/reports'
import type { CaseOrigin } from '@/types/ui/routes'
import type { ReportRowProps, ReportsPageProps } from '@/types/ui/reports'

function ReportRow({ report, session, titleRef, openCase }: ReportRowProps) {
  const [open, toggle] = useState(false)
  const { title, path } = report
  return (
    <article>
      <header className="report-heading">
        <div className="report-title">
          <div>
            <button
              type="button"
              className="case-title-link"
              ref={titleRef}
              title="查看用例详情"
              onClick={openCase}
            >
              {title}
            </button>
            <ReportStatus report={report} />
          </div>
          <small>{path}</small>
        </div>
        <div className="report-actions">
          <Button
            size="sm"
            icon={<IconRefreshOutlineRegular />}
            onClick={openCase}
          >
            打开用例复测
          </Button>
          <Button
            size="sm"
            variant="outline"
            icon={
              open ? (
                <IconChevronUpOutlineRegular />
              ) : (
                <IconChevronDownOutlineRegular />
              )
            }
            aria-expanded={open}
            onClick={() => toggle(!open)}
          >
            {open ? '收起' : '查看报告'}
          </Button>
        </div>
      </header>
      {open && <ReportBody report={report} session={session} />}
    </article>
  )
}

export function ReportsPage({
  session,
  exceptions,
  scrollToTop,
}: ReportsPageProps) {
  const { page: activePage, origin, navigate } = useProjectRouter()
  const source = exceptions ? 'exceptions' : 'reports'
  const [restored, setRestored] = useState<CaseOrigin>()
  const targetId =
    origin?.page === source && origin !== restored ? origin.reportId : undefined
  const target = useRef<HTMLButtonElement>(null)
  const [query, setQuery] = useState('')
  const [reports, setReports] = useState<Report[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [version, refresh] = useState(0)
  const [loading, setLoading] = useState(true)
  const [requested, setPage] = useState(1)
  const [size, setSize] = useState(10)
  function changePage(next: number) {
    setPage(next)
    scrollToTop()
  }
  function search(value: string) {
    setQuery(value)
    setPage(1)
  }
  useEffect(
    () => session.reports.subscribe(() => refresh((v) => v + 1)),
    [session],
  )
  useEffect(() => {
    let stale = false
    setLoading(true)
    session.reports
      .load()
      .then(
        (result) => {
          if (stale) return
          setReports(result.reports)
          setErrors(result.errors)
        },
        (error) => {
          if (!stale) setErrors([error.message])
        },
      )
      .finally(() => {
        if (!stale) setLoading(false)
      })
    return () => {
      stale = true
    }
  }, [version, session])
  const {
    page,
    pages,
    rows: groups,
    first,
    last,
    total,
  } = paginateReports(reports, { query, exceptions, requested, size, targetId })
  const navigation = { label: '报告', page, pages, change: changePage }
  useEffect(() => {
    if (activePage !== source || loading) return
    // 数据更新可能改变原报告所在页。定位完成后保留新页码，后续翻页不再受返回目标影响。
    if (page !== requested) setPage(page)
    if (!targetId) return
    setRestored(origin)
    target.current?.focus({ preventScroll: true })
    target.current?.scrollIntoView({ block: 'center' })
  }, [activePage, source, targetId, loading, page, requested, origin])
  return (
    <section className="reports-page" hidden={activePage !== source}>
      <header>
        <h2>{exceptions ? '异常报告' : '验收报告'}</h2>
        <Button
          size="sm"
          disabled={loading}
          onClick={() => refresh((v) => v + 1)}
        >
          刷新报告
        </Button>
      </header>
      <Input
        className="report-search"
        icon={<IconSearchOutlineRegular />}
        aria-label="搜索报告"
        placeholder="搜索标题、用例路径、环境、状态或任务编号"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      {errors.length > 0 && <p role="alert">{errors.join('、')}</p>}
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
      {groups.map(({ rows, visible }) => {
        const { batch, environment, platform, total: batchSize } = rows[0]
        const { summary } = summarizeOutcomes(rows)
        return (
          <section key={batch} className="report-group">
            <header>
              <b>
                {environment} · {platform === 'pc' ? '电脑端' : '移动端'}
              </b>
              <time>
                {new Date(rows[rows.length - 1].started).toLocaleString(
                  'zh-CN',
                )}
              </time>
            </header>
            {batchSize > 1 && (
              <p>
                批次 {batch.slice(0, 8)} · 已记录 {rows.length} / {batchSize} ·{' '}
                {summary}
              </p>
            )}
            {visible.map((report) => (
              <ReportRow
                key={report.id}
                report={report}
                session={session}
                titleRef={targetId === report.id ? target : undefined}
                openCase={() =>
                  navigate(detailRoute(report.path), {
                    page: source,
                    reportId: report.id,
                  })
                }
              />
            ))}
          </section>
        )
      })}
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
