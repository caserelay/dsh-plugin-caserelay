import {
  Button,
  IconChevronDownOutlineRegular,
  IconChevronUpOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useLayoutEffect, useRef, useState } from 'react'
import { ReportBody, ReportStatus } from '@/client/components/ReportBody'
import type { CaseReportsProps } from '@/types/ui/reports'

const pageSize = 5

export function CaseReports({
  reports,
  session,
  expanded,
  toggle,
}: CaseReportsProps) {
  const [limit, setLimit] = useState(pageSize)
  const active = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    // 上方报告收起后，保持新展开的报告标题可见。
    active.current?.scrollIntoView({ block: 'nearest' })
  }, [expanded])
  return (
    <>
      <div className="case-report-list">
        {reports.slice(0, limit).map((report) => {
          const { id, started, environment, platform } = report
          const open = expanded === id
          const Chevron = open
            ? IconChevronUpOutlineRegular
            : IconChevronDownOutlineRegular
          return (
            <article key={id}>
              <button
                type="button"
                ref={open ? active : null}
                className="case-report-toggle"
                aria-expanded={open}
                onClick={() => toggle(open ? undefined : id)}
              >
                <ReportStatus report={report} />
                <span>
                  {environment} · {platform === 'pc' ? '电脑端' : '移动端'}
                </span>
                <time dateTime={new Date(started).toISOString()}>
                  {new Date(started).toLocaleString('zh-CN')}
                </time>
                <Chevron size={16} />
              </button>
              {open && <ReportBody report={report} session={session} />}
            </article>
          )
        })}
      </div>
      {reports.length > limit && (
        <Button size="sm" onClick={() => setLimit((n) => n + pageSize)}>
          加载更多
        </Button>
      )}
    </>
  )
}
