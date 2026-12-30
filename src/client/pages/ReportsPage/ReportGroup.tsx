import { Button, Checkbox, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState, useRef } from 'react'
import { useProjectRouter } from '@/client/router/useProjectRouter'
import { paths } from '@/client/router/routes'
import { summarizeOutcomes } from '@/shared/reports'
import { formatBatchTitle } from '@/client/utils/batch'
import { acceptanceResult, canRetest } from '@/shared/retests'
import { ReportRow } from './ReportRow'
import { RetestForm } from './RetestForm'
import type { ReportGroupProps } from '@/types/ui/reports'

export function ReportGroup({
  rows,
  visible,
  index,
  queue,
  session,
  exceptions,
  jump,
  targetId,
  expand,
}: ReportGroupProps) {
  const { navigate } = useProjectRouter()
  const group = useRef<HTMLElement>(null)
  function started() {
    if (!group.current) return
    setConfirm([])
    select([])
    if (!group.current.closest('[hidden]')) navigate(paths.tasks)
  }
  const [selection, select] = useState<string[]>([])
  const [confirm, setConfirm] = useState<string[]>([])
  const { batch, environment, platform, total, retest } = rows[0]
  const root = index.originals.get(retest?.batch ?? batch)
  // 只复测整单中的一条用例时，仍展示原批次的标题和结论。
  const single = root?.kind === 'single'
  const groupTitle = single
    ? retest
      ? '单条复测'
      : '单条执行'
    : formatBatchTitle(root?.title ?? '批次 ' + batch.slice(0, 8))
  const result = root && !single && acceptanceResult(root, index)
  const hasRetests = rows.some(
    (r) => (index.byReport.get(r.id)?.attempts.length ?? 0) > 1,
  )
  const showRun =
    !single && !exceptions && (retest || (total > 1 && (!root || hasRetests)))
  const candidates = visible.filter((r) =>
    canRetest(r, index.byReport.get(r.id)),
  )
  const selected = candidates.filter((r) => selection.includes(r.id))
  const preview = candidates.filter((r) => confirm.includes(r.id))
  const all = selected.length === candidates.length
  const pending = confirm.length > 0 && preview.length === confirm.length

  return (
    <section className="report-group" ref={group}>
      <header>
        <div className="group-name">
          {!single && retest && <Tag tone="info">复测</Tag>}
          <b>{groupTitle}</b>
          <small>
            {environment} · {platform.toUpperCase() || '未指定平台'} ·{' '}
            {rows[0].batchId?.slice(-8) ?? batch.slice(0, 8)}
          </small>
        </div>
        <time>
          {new Date(rows[rows.length - 1].started).toLocaleString('zh-CN')}
        </time>
      </header>
      {result && (
        <div className="acceptance-result">
          <b>整单结论</b>
          <Tag tone={result.tone}>{result.label}</Tag>
          <span>{result.summary}</span>
          {!showRun && !exceptions && total > 1 && (
            <small>
              已记录 {rows.length} / {total}
            </small>
          )}
          {retest && (
            <button
              type="button"
              className="case-title-link"
              onClick={() => jump(retest.original)}
            >
              原批次{' '}
              {rows[0].originalBatchId?.slice(-8) ?? retest.batch.slice(0, 8)}
            </button>
          )}
        </div>
      )}
      {showRun && (
        <p>
          {retest ? '本次复测' : '本次执行'} · 已记录 {rows.length} / {total} ·{' '}
          {summarizeOutcomes(rows).summary}
        </p>
      )}
      {exceptions && !pending && candidates.length > 0 && (
        <div className="retest-tools">
          <Checkbox
            label={'全选可复测项（' + candidates.length + '）'}
            checked={all}
            indeterminate={!all && !!selected.length}
            onChange={(checked) => {
              select(checked ? candidates.map((r) => r.id) : [])
              setConfirm([])
            }}
          />
          <Button
            size="sm"
            variant="primary"
            disabled={!selected.length}
            onClick={() => setConfirm(selected.map((r) => r.id))}
          >
            批量复测（{selected.length}）
          </Button>
        </div>
      )}
      {pending && (
        <RetestForm
          key={confirm.join(',')}
          reports={preview}
          queue={queue}
          index={index}
          started={started}
          cancel={() => setConfirm([])}
        />
      )}
      <div hidden={exceptions && pending}>
        {visible.map((report) => {
          const history = index.byReport.get(report.id)
          return (
            <ReportRow
              key={report.id}
              report={report}
              session={session}
              history={history}
              exceptions={exceptions}
              jump={jump}
              target={targetId === report.id}
              expand={expand}
              checked={selected.some((r) => r.id === report.id)}
              onCheck={(checked) => {
                select((old) =>
                  checked
                    ? [...old, report.id]
                    : old.filter((id) => id !== report.id),
                )
                setConfirm([])
              }}
              onRetest={() => setConfirm([report.id])}
            />
          )
        })}
      </div>
    </section>
  )
}
