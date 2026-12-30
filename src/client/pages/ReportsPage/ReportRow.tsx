import { DeleteButton } from '@/client/components/DeleteButton'
import { reportDeleteDetail } from './ReportSelection'
import { RuleList } from '@/client/components/RulePicker'
import {
  Button,
  Checkbox,
  IconChevronDownOutlineRegular,
  IconChevronUpOutlineRegular,
  IconRefreshOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useState, useRef } from 'react'
import { canRetest, isException } from '@/shared/retests'
import { caseDirectory, caseId } from '@/client/utils/caseFilters'
import { ReportBody, ReportStatus } from '@/client/components/ReportBody'
import { detailRoute } from '@/client/router/routes'
import { useProjectRouter } from '@/client/router/useProjectRouter'
import type { CaseHistory } from '@/shared/retests'
import type { ReportBodyProps } from '@/types/ui/reports'

interface ReportRowProps extends ReportBodyProps {
  sequence: number
  history?: CaseHistory
  exceptions: boolean
  checked: boolean
  onCheck: (value: boolean) => void
  onRetest: () => void
  caseExists?: boolean
  onDelete: () => Promise<void>
  jump: (id: string) => void
  target: boolean
  expand?: boolean
}

export function ReportRow({
  sequence,
  report,
  session,
  history,
  exceptions,
  checked,
  onCheck,
  onRetest,
  caseExists,
  onDelete,
  jump,
  target,
  expand,
}: ReportRowProps) {
  const { navigate } = useProjectRouter()
  const [open, toggle] = useState(false)
  const titleRef = useRef<HTMLButtonElement>(null)
  const { title, path, id } = report
  const selectable = caseExists && canRetest(report, history)
  const attempts = history?.attempts ?? []
  const position = attempts.findIndex((r) => r.id === id)
  const hasHistory = history && attempts.length > 1
  const latest =
    history &&
    history.latest.id !== id &&
    history.latest.id !== history.original.id
      ? history.latest
      : undefined
  const next = attempts[position + 1]
  const previous = attempts[position - 1]
  useEffect(() => {
    if (!target) return
    if (expand) toggle(true)
    titleRef.current?.focus({ preventScroll: true })
    titleRef.current?.scrollIntoView({ block: 'center' })
  }, [target, expand])

  return (
    <article data-picked={checked}>
      <header className="report-heading">
        <Checkbox
          className="report-pick"
          label={'选择报告 ' + title}
          checked={checked}
          onChange={onCheck}
        />
        <span className="report-sequence">
          {String(sequence).padStart(2, '0')}
        </span>
        <div className="report-title">
          <div className="report-name">
            <button
              type="button"
              className="case-title-link"
              ref={titleRef}
              disabled={!caseExists}
              title={caseExists ? '查看用例详情' : undefined}
              onClick={() =>
                navigate(detailRoute(path), {
                  page: exceptions ? 'exceptions' : 'reports',
                  reportId: id,
                })
              }
            >
              {title}
            </button>
            <ReportStatus report={report} />
          </div>
          <div className="report-history">
            <code title={path}>
              {caseDirectory(path)} / {caseId(path)}
            </code>
            {hasHistory && (
              <>
                <span className="report-attempt">
                  {position ? '第 ' + position + ' 次复测' : '首次执行'}
                </span>
                {latest && (
                  <span className="report-latest">
                    <span aria-hidden="true">→</span>
                    <button type="button" onClick={() => jump(latest.id)}>
                      最新复测
                      <ReportStatus report={latest} />
                    </button>
                  </span>
                )}
                {position > 0 && (
                  <button
                    type="button"
                    onClick={() => jump(history.original.id)}
                  >
                    原报告
                  </button>
                )}
                {position > 1 && previous.id !== latest?.id && (
                  <button type="button" onClick={() => jump(previous.id)}>
                    上次复测
                  </button>
                )}
                {next && next.id !== history.latest.id && (
                  <button type="button" onClick={() => jump(next.id)}>
                    下次复测
                  </button>
                )}
                {exceptions && report.retest && (
                  <time>
                    {new Date(report.started).toLocaleString('zh-CN')}
                  </time>
                )}
              </>
            )}
          </div>
          {caseExists === false && <small>用例已删除或不可用</small>}
          {caseExists &&
            !history &&
            isException(report) &&
            report.tool !== 'Playwright' && (
              <small>找不到匹配的原执行计划，请打开用例重新执行。</small>
            )}
        </div>
        <div className="report-actions">
          {history?.pending && history.latest.id === id && (
            <small>复测任务已创建</small>
          )}
          {selectable && (
            <Button
              size="sm"
              icon={<IconRefreshOutlineRegular />}
              onClick={onRetest}
            >
              复测
            </Button>
          )}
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
            {open ? '收起报告' : '查看报告'}
          </Button>
          <DeleteButton
            kind="报告"
            title={title}
            detail={reportDeleteDetail(report)}
            onConfirm={onDelete}
          />
        </div>
      </header>
      {open && (
        <RuleList rules={report.snapshots ?? history?.tasks.get(id)?.rules} />
      )}
      {open && <ReportBody report={report} session={session} />}
    </article>
  )
}
