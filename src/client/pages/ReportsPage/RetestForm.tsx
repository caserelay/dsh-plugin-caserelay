import { useLayoutEffect, useRef, useState } from 'react'
import {
  Button,
  Checkbox,
  IconPlayOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { ExecutionPrompt } from '@/client/components/ExecutionPrompt'
import {
  RulePicker,
  RuleList,
  useAdditionalRules,
} from '@/client/components/RulePicker'
import { useCatalog } from '@/client/hooks/useCases'
import { jobTask } from '@/shared/jobs'
import { useProjectRouter } from '@/client/router/useProjectRouter'
import { ReportStatus } from '@/client/components/ReportBody'
import { RunOptions } from '@/client/components/RunOptions'
import { mergeRules } from '@/shared/rules'
import type { Report } from '@/types/reports'
import type { TaskQueue } from '@/client/tasks/queue'
import type { RetestIndex } from '@/shared/retests'

interface RetestFormProps {
  reports: Report[]
  queue: TaskQueue
  index: RetestIndex
  started: () => void
  cancel: () => void
}

export function RetestForm({
  reports,
  queue,
  index,
  started,
  cancel,
}: RetestFormProps) {
  const { page } = useProjectRouter()
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const form = useRef<HTMLDivElement>(null)
  const { job, task } = index.byReport.get(reports[0].id)!
  const selected = new Map(reports.map((r) => [r.path, r]))
  const rows = job.rows.filter((row) => selected.has(row.path))
  const [reuse, setReuse] = useState(true)
  const { items, loading } = useCatalog()
  const { picker, extra, invalid } = useAdditionalRules()
  const current = new Map(items.map((item) => [item.path, item]))
  const unavailable =
    !reuse &&
    (loading ||
      invalid ||
      rows.some(
        (row) => !current.has(row.path) || current.get(row.path)?.ruleError,
      ))
  const rules = new Map(
    rows.map((row) => [
      row.path,
      reuse
        ? jobTask(job, row.task!).rules
        : mergeRules(current.get(row.path)?.resolvedRules, extra),
    ]),
  )
  const active = page === 'reports' || page === 'exceptions'
  useLayoutEffect(() => {
    if (active) form.current?.scrollIntoView({ block: 'nearest' })
  }, [active])
  async function start() {
    if (busy || unavailable) return
    setBusy(true)
    setError('')
    try {
      await queue.retest(
        reports.map((r) => r.id),
        prompt,
        reuse ? undefined : rules,
      )
      started()
    } catch (e) {
      setError(e instanceof Error ? e.message : '创建复测任务失败。')
      setBusy(false)
    }
  }

  return (
    <div className="retest-form" ref={form}>
      <section className="run-settings" aria-label="复测设置">
        <h2>复测设置</h2>
        <RunOptions fixed={task}>
          <div className="batch-tools retest-rules">
            <Checkbox
              label="沿用原批次规则快照"
              checked={reuse}
              onChange={setReuse}
              disabled={busy}
            />
            {!reuse && <small>使用用例当前的默认规则，也可追加规则。</small>}
          </div>
          {!reuse && <RulePicker {...picker} />}
          {unavailable && (
            <p role="alert">当前用例或规则无法完整读取，请刷新项目。</p>
          )}
          <ExecutionPrompt
            batch={rows.length > 1}
            value={prompt}
            onChange={setPrompt}
            disabled={busy}
            task={{ ...rows[0].task!, rules: rules.get(rows[0].path) }}
          />
          <div className="task-controls">
            <Button onClick={cancel} disabled={busy}>
              取消
            </Button>
            <Button
              onClick={() => void start()}
              variant="primary"
              icon={<IconPlayOutlineRegular />}
              disabled={busy || unavailable}
            >
              {busy ? '创建中…' : `开始复测（${rows.length}）`}
            </Button>
          </div>
          {error && <p role="alert">{error}</p>}
        </RunOptions>
      </section>

      <section className="batch-plan" aria-label="复测清单">
        <header>
          <h2>
            复测清单 <span>共 {rows.length} 条</span>
          </h2>
          <small>上次结果</small>
        </header>
        <ol>
          {rows.map((row) => (
            <li key={row.path} className="batch-row">
              <strong>{row.title}</strong>
              <small>{row.path}</small>
              <RuleList rules={rules.get(row.path)} />
              <ReportStatus report={selected.get(row.path)!} />
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
