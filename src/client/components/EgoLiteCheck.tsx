import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { evidencePath, probePrompt } from '../dsh/probe'
import type { CheckSession } from '../dsh/session'
import { useProbe, type Status } from '../hooks/useProbe'

const labels: Record<Status, string> = {
  sending: '正在发送',
  queued: '等待执行',
  running: '执行中',
  loading: '读取截图',
  passed: '通过',
  failed: '失败',
  cancelled: '已中断',
  unknown: '待核实',
  timeout: '等待超时',
}

export function EgoLiteCheck({
  busy,
  session,
}: {
  busy: boolean
  session: CheckSession
}) {
  const { start, pending, result, warning, preview, run, reload } =
    useProbe(session)
  return (
    <aside>
      <h2>Ego Lite 连接检查</h2>
      <p>
        在当前会话中让 Agent 访问 TodoMVC 演示站，核对输入框占位文字并截图。
      </p>
      <details>
        <summary>查看发送内容</summary>
        <p>{probePrompt(run?.id || '本次任务编号')}</p>
      </details>
      <Button variant="outline" disabled={busy || pending} onClick={start}>
        {pending ? '检查中…' : result ? '重新检查' : '开始检查'}
      </Button>
      {result && (
        <section className="check-result" aria-live="polite">
          <b data-status={result.status}>{labels[result.status]}</b>
          {result.text && <p>{result.text}</p>}
          {warning && (
            <>
              <p role="alert">{warning}</p>
              <Button size="sm" onClick={reload}>
                重新读取截图
              </Button>
            </>
          )}
          {preview && run && (
            <figure>
              <a href={preview} target="_blank" rel="noreferrer">
                <img src={preview} alt="本次 TodoMVC 输入框截图" />
              </a>
              <figcaption>
                <a href={preview} download={run.id + '.png'}>
                  下载截图
                </a>{' '}
                · {evidencePath(run.id)}
              </figcaption>
            </figure>
          )}
        </section>
      )}
    </aside>
  )
}
