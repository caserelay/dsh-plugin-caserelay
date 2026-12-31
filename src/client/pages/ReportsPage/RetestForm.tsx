import { errorNotice, type Notice } from '@/shared/messages'
import { useTranslation } from '@/client/i18n'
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
  const t = useTranslation()
  const { page } = useProjectRouter()
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Notice>('')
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
      setError(errorNotice(e, 'error.retest'))
      setBusy(false)
    }
  }

  return (
    <div className="retest-form" ref={form}>
      <section className="run-settings" aria-label={t('retest.settings')}>
        <h2>{t('retest.settings')}</h2>
        <RunOptions fixed={task}>
          <div className="batch-tools retest-rules">
            <Checkbox
              label={t('retest.reuse')}
              checked={reuse}
              onChange={setReuse}
              disabled={busy}
            />
            {!reuse && <small>{t('retest.defaults')}</small>}
          </div>
          {!reuse && <RulePicker {...picker} />}
          {unavailable && <p role="alert">{t('retest.unreadable')}</p>}
          <ExecutionPrompt
            batch={rows.length > 1}
            value={prompt}
            onChange={setPrompt}
            disabled={busy}
            tasks={[{ ...rows[0].task!, rules: rules.get(rows[0].path) }]}
          />
          <div className="task-controls">
            <Button onClick={cancel} disabled={busy}>
              {t('common.cancel')}
            </Button>
            <Button
              onClick={() => void start()}
              variant="primary"
              icon={<IconPlayOutlineRegular />}
              disabled={busy || unavailable}
            >
              {busy
                ? t('common.creating')
                : t('retest.startHint', { count: rows.length })}
            </Button>
          </div>
          {error && <p role="alert">{t.message(error)}</p>}
        </RunOptions>
      </section>

      <section className="batch-plan" aria-label={t('retest.plan')}>
        <header>
          <h2>
            {t('retest.plan')}{' '}
            <span>{t('common.total', { count: rows.length })}</span>
          </h2>
          <small>{t('retest.last')}</small>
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
