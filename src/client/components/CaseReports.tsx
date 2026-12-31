import { useTranslation } from '@/client/i18n'
import { jobTask } from '@/shared/jobs'
import { matchesRun } from '@/shared/retests'
import { RuleList } from './RulePicker'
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
  jobs,
  session,
  expanded,
  toggle,
}: CaseReportsProps) {
  const t = useTranslation()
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
          const job = open
            ? jobs.find((job) => job.id === report.batch)
            : undefined
          const task = job?.rows.find((row) =>
            matchesRun(report, job, row),
          )?.task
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
                  {report.retest && t('run.retestPrefix') + ' '}
                  {environment} ·{' '}
                  {platform === 'pc'
                    ? t('platform.desktop')
                    : platform === 'mb'
                      ? t('platform.mobile')
                      : t('platform.unspecified')}
                </span>
                <time dateTime={new Date(started).toISOString()}>
                  {new Date(started).toLocaleString(t.locale)}
                </time>
                <Chevron size={16} />
              </button>
              {open && (
                <RuleList
                  rules={
                    report.snapshots ??
                    (job && task ? jobTask(job, task).rules : undefined)
                  }
                />
              )}
              {open && <ReportBody report={report} session={session} />}
            </article>
          )
        })}
      </div>
      {reports.length > limit && (
        <Button size="sm" onClick={() => setLimit((n) => n + pageSize)}>
          {t('common.more')}
        </Button>
      )}
    </>
  )
}
