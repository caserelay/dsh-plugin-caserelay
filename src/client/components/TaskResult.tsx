import {
  Button,
  IconRefreshOutlineRegular,
  IconPlayOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { StepGallery } from '@/client/components/StepEvidence'
import { outcomeLabel } from '@/shared/reports'
import { evidenceSummary, readStepResults } from '@/client/utils/evidence'
import type { TaskResultProps } from '@/types/jobs'

export function TaskResult({
  queue,
  session,
  row,
  report,
  history,
  showStatus = true,
}: TaskResultProps) {
  const [busy, setBusy] = useState<'check' | 'run'>()
  const [error, setError] = useState('')
  const [checked, setChecked] = useState(false)
  if (!report || !row.task) return <p>未读取到报告，请刷新任务。</p>
  const unknown = report.status === 'unknown'
  const newer =
    history && history.latest.id !== report.id ? history.latest : undefined
  async function handle(action: 'check' | 'run') {
    if (busy || !report) return
    setBusy(action)
    setError('')
    setChecked(false)
    try {
      if (action === 'run') {
        await queue.rerun(report.batch, report.id)
      } else {
        await queue.recheck(report.batch, report.id)
        setChecked(true)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '操作失败，请刷新任务。')
    } finally {
      setBusy(undefined)
    }
  }
  const empty =
    !report.available.length &&
    !report.preconditionBlocked &&
    !report.cleanupIssue &&
    !readStepResults(report.text, report.actions.length).results.size
  return (
    <section className="check-result task-result">
      <header>
        {empty ? (
          <p className="task-text">
            {showStatus && <b>{outcomeLabel(report)} · </b>}
            {report.text || '暂无步骤结果或截图。'}
          </p>
        ) : (
          <b>
            {showStatus && outcomeLabel(report) + ' · '}
            {evidenceSummary(report).summary}
          </b>
        )}
        {unknown &&
          (newer ? (
            <small role="status">最新结果 · {outcomeLabel(newer)}</small>
          ) : history?.pending ? (
            <small role="status">
              已创建单条任务 · {history.pending.slice(0, 8)}
            </small>
          ) : (
            <div className="task-controls">
              <Button
                size="sm"
                variant="outline"
                disabled={!!busy}
                icon={<IconRefreshOutlineRegular />}
                title="重新读取回执和截图"
                onClick={() => void handle('check')}
              >
                {busy === 'check' ? '核对中…' : '重新核对'}
              </Button>
              {history && (
                <Button
                  size="sm"
                  variant="primary"
                  disabled={!!busy}
                  icon={<IconPlayOutlineRegular />}
                  title="仅重新执行这条用例，沿用本轮环境、平台、业务规则和追加提示词"
                  onClick={() => void handle('run')}
                >
                  {busy === 'run' ? '创建中…' : '重新执行'}
                </Button>
              )}
            </div>
          ))}
      </header>
      {error && <small role="alert">{error}</small>}
      {unknown && checked && !busy && !newer && !history?.pending && (
        <small role="status">当前证据仍不完整，请核对原会话。</small>
      )}
      {empty ? (
        <details>
          <summary>查看计划步骤（{report.actions.length}）</summary>
          <ol>
            {report.actions.map((action, index) => (
              <li key={index}>
                {action}
                <small>预期结果 · {report.expected[index]}</small>
              </li>
            ))}
          </ol>
        </details>
      ) : (
        <StepGallery
          key={report.id}
          session={session}
          task={row.task}
          id={report.id}
          available={report.available}
          text={report.text}
          preconditionBlocked={report.preconditionBlocked}
          cleanupIssue={report.cleanupIssue}
        />
      )}
    </section>
  )
}
