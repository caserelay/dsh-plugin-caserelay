import { Disclosure } from '@/client/components/Disclosure'
import {
  Button,
  IconSearchOutlineRegular,
  Input,
  Tag,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useState, useEffect } from 'react'
import { outcomes } from '@/shared/reports'
import { StepGallery } from '@/client/components/StepEvidence'
import { detailRoute } from '@/client/router/routes'
import { useProjectRouter } from '@/client/router/useProjectRouter'
import type { Report } from '@/types/reports'
import type { ReportRowProps, ReportsPageProps } from '@/types/ui/reports'

function ReportRow({ report, session }: ReportRowProps) {
  const { navigate } = useProjectRouter()
  const [open, toggle] = useState(false)
  const { id, title, path, status, available, actions, expected, text } = report
  return (
    <article>
      <header>
        <div>
          <strong>{title}</strong>
          <small>{path}</small>
        </div>
        <div className="batch-tools">
          <Tag tone={status === 'passed' ? 'success' : 'neutral'}>
            {outcomes[status]}
          </Tag>
          <Button
            size="sm"
            variant="outline"
            aria-expanded={open}
            onClick={() => toggle(!open)}
          >
            {open ? '收起' : '查看报告'}
          </Button>
          <Button size="sm" onClick={() => navigate(detailRoute(path))}>
            打开用例复测
          </Button>
        </div>
      </header>
      {open && (
        <div className="report-body">
          <small>任务编号 {id}</small>
          <h3>实际结果</h3>
          <p className="task-text">{text}</p>
          {available.length !== actions.length && (
            <p role="alert">
              无可读截图的步骤：
              {actions
                .map((_, i) => i + 1)
                .filter((n) => !available.includes(n))
                .join('、')}
            </p>
          )}
          <StepGallery
            task={{ actions, count: actions.length, expected }}
            session={session}
            id={id}
            text={text}
            available={available}
          />
          <Disclosure title="查看全部操作与预期">
            <ol>
              {actions.map((action, i) => (
                <li key={i}>
                  {action}
                  <p>预期：{expected[i]}</p>
                </li>
              ))}
            </ol>
          </Disclosure>
        </div>
      )}
    </article>
  )
}

export function ReportsPage({ session, exceptions }: ReportsPageProps) {
  const [query, setQuery] = useState('')
  const [reports, setReports] = useState<Report[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [version, refresh] = useState(0)
  const [loading, setLoading] = useState(true)
  const [limit, more] = useState(10)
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
  const batches = new Map<string, Report[]>()
  for (const item of reports) {
    const group = batches.get(item.batch) ?? []
    group.push(item)
    batches.set(item.batch, group)
  }
  const needle = query.trim().toLowerCase()
  function matches(item: Report) {
    return (
      (!exceptions || item.status !== 'passed') &&
      [
        item.title,
        item.path,
        item.environment,
        item.platform,
        item.batch,
        item.id,
        outcomes[item.status],
      ].some((v) => v.toLowerCase().includes(needle))
    )
  }
  const groups = [...batches.values()].filter((rows) => rows.some(matches))
  return (
    <section className="reports-page">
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
        onChange={(e) => {
          setQuery(e.target.value)
          more(10)
        }}
      />
      {errors.length > 0 && <p role="alert">{errors.join('、')}</p>}
      <p role="status">
        {loading
          ? '正在读取报告…'
          : groups.length
            ? groups.length + ' 次验收'
            : query || exceptions
              ? '没有匹配的报告'
              : '暂无验收报告，执行用例后会自动保存。'}
      </p>
      {groups.slice(0, limit).map((rows) => {
        const first = rows[0]
        const passed = rows.filter((r) => r.status === 'passed').length
        return (
          <section key={first.batch} className="report-group">
            <header>
              <b>
                {first.environment} ·{' '}
                {first.platform === 'pc' ? '电脑端' : '移动端'}
              </b>
              <time>
                {new Date(rows[rows.length - 1].started).toLocaleString(
                  'zh-CN',
                )}
              </time>
            </header>
            {first.total > 1 && (
              <p>
                批次 {first.batch.slice(0, 8)} · 已记录 {rows.length} /{' '}
                {first.total} · 通过 {passed} · 异常 {rows.length - passed}
              </p>
            )}
            {rows
              .filter(matches)
              .reverse()
              .map((report) => (
                <ReportRow key={report.id} report={report} session={session} />
              ))}
          </section>
        )
      })}
      {groups.length > limit && (
        <Button onClick={() => more((n) => n + 10)}>加载更多</Button>
      )}
    </section>
  )
}
