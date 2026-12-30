import { Screenshot } from '@/client/components/Screenshot'
import { Disclosure } from '@/client/components/Disclosure'
import { LiveSteps, StepGallery } from '@/client/components/StepEvidence'
import { PromptPreview } from './PromptPreview'
import {
  Button,
  StateDot,
  type StateDotState,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { evidencePath, probePrompt } from '@/client/dsh/probe'
import { useProbe } from '@/client/hooks/useProbe'
import type { ProbeStatus } from '@/types/execution'
import type { AgentTaskProps, WaitNoticeProps } from '@/types/ui/execution'

export const labels: Record<ProbeStatus, string> = {
  sending: '正在发送',
  queued: '等待执行',
  running: '执行中',
  loading: '读取截图',
  passed: '通过',
  blocked: '阻塞',
  failed: '失败',
  error: '执行异常',
  cancelled: '已中断',
  unknown: '待核实',
  detached: '已停止等待',
}

export const indicator: Record<ProbeStatus, StateDotState> = {
  sending: 'ongoing',
  queued: 'ongoing',
  running: 'ongoing',
  loading: 'ongoing',
  passed: 'done',
  blocked: 'warning',
  failed: 'error',
  error: 'warning',
  cancelled: 'idle',
  unknown: 'warning',
  detached: 'warning',
}

export function AgentTask({ task, busy = false, session }: AgentTaskProps) {
  const {
    slow,
    detach,
    available,
    start,
    pending,
    result,
    warning,
    preview,
    run,
    reload,
  } = useProbe(session, task)
  return (
    <aside>
      {!task && (
        <>
          <h2>浏览器实测（可选）</h2>
          <p>
            在当前会话中让 Agent 通过 Ego Lite 访问 TodoMVC
            演示站，核对输入框占位文字并截图。
          </p>
        </>
      )}
      <Disclosure title="查看发送内容">
        {task ? (
          <PromptPreview task={task} runId={run?.id} />
        ) : (
          <p className="task-text">{probePrompt(run?.id || '本次任务编号')}</p>
        )}
      </Disclosure>
      <Button
        variant={task ? 'primary' : 'outline'}
        disabled={busy || pending}
        onClick={start}
      >
        {task
          ? pending
            ? '执行中…'
            : result
              ? '重新执行'
              : '执行用例'
          : pending
            ? '检查中…'
            : result
              ? '重新实测'
              : '开始实测'}
      </Button>
      {result && (
        <section className="check-result" aria-live="polite">
          {task && pending && run?.steps ? (
            <LiveSteps
              key={run.id}
              session={session}
              task={task}
              id={run.id}
              started={run.started}
              label={labels[result.status]}
            />
          ) : (
            <b className="check-status">
              <StateDot state={indicator[result.status]} />
              {result.preconditionBlocked
                ? '前置条件阻塞'
                : labels[result.status]}
            </b>
          )}
          {result.status === 'detached' && (
            <Button size="sm" onClick={reload}>
              继续等待本次结果
            </Button>
          )}
          {slow && <WaitNotice detach={detach} reload={reload} />}
          {task && run?.steps && !pending ? (
            <StepGallery
              key={run.id}
              task={task}
              session={session}
              id={run.id}
              available={available}
              text={result.text}
              preconditionBlocked={result.preconditionBlocked}
              cleanupIssue={result.cleanupIssue}
            />
          ) : (
            result.text && !(task && pending) && <p>{result.text}</p>
          )}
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
              <Screenshot
                src={preview}
                alt={task ? '本次验收截图' : '本次 TodoMVC 输入框截图'}
              />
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

export function WaitNotice({ detach, reload }: WaitNoticeProps) {
  return (
    <div>
      <p>
        已等待超过 5 分钟，仍在自动检查回执。停止等待不会取消 Agent
        任务，批量执行将停止派发。
      </p>
      <Button size="sm" variant="outline" onClick={reload}>
        刷新结果
      </Button>
      <Button size="sm" onClick={detach}>
        停止等待
      </Button>
    </div>
  )
}
