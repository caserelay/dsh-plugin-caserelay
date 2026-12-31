import { msg, originalText, MessageError } from '@/shared/messages'
import {
  parseReceipt,
  resultToolName,
  resultInstruction,
  placeholder,
} from '@/shared/result'
import { readWorkspaceBytes } from '@/client/dsh/project'
import { readToolTurn } from '@/client/dsh/toolTurn'
import type { ClientContext, FileEntry } from '@/types/dsh/client'
import type { EventEntry } from '@/types/dsh/events'
import type { ProbeResult } from '@/types/execution'

export const evidenceDir = (id: string) => '.caserelay/checks/' + id
export const evidencePath = (id: string, step?: number) =>
  evidenceDir(id) + (step === undefined ? '' : '/' + step) + '.png'

export function evidenceSteps(entries: readonly FileEntry[], count: number) {
  const files = new Set(
    entries.filter((e) => e.type === 'file').map((e) => e.name),
  )
  return Array.from({ length: count }, (_, i) => i + 1).filter((n) =>
    files.has(n + '.png'),
  )
}

export function probePrompt(id: string) {
  return `[CaseRelay ${id}] [probe] 请用 ego-browser 在 Ego Lite 新建独立任务空间，打开 https://demo.playwright.dev/todomvc/#/，只读核对新增待办输入框的占位文字是否完全等于 ${placeholder}。将本次输入框截图保存为当前工作区下的 ${evidencePath(id)}，必要时创建目录。最后只关闭本次创建的空间。只有核对一致且截图已保存才能报告 PASS，actual 填写实际占位文字。${resultInstruction(id)}`
}

export function readRun(
  entries: readonly EventEntry[],
  id: string,
  count?: number,
  requestId?: string,
): ProbeResult | undefined {
  const turn = readToolTurn(
    entries,
    id,
    resultToolName,
    'caserelayResult',
    requestId,
  )
  if (turn?.status !== 'submitted') return turn
  return receiptResult(turn.payload, id, count)
}

export function receiptResult(
  raw: unknown,
  id: string,
  count?: number,
): ProbeResult {
  try {
    const { steps, runId, ...notes } = parseReceipt(raw, count)
    if (runId !== id) throw new Error()
    const status = steps.some((s) => s.status === 'FAIL')
      ? 'failed'
      : notes.preconditionBlocked ||
          notes.cleanupIssue ||
          steps.some((s) => s.status === 'BLOCKED')
        ? 'blocked'
        : 'passed'
    const result =
      count === undefined
        ? steps[0].actual
        : steps
            .map(
              (step, index) =>
                index +
                1 +
                '. ' +
                step.status +
                ' ' +
                step.actual.replace(/[\r\n]+/g, ' '),
            )
            .join('\n')
    return { status, text: result, ...notes }
  } catch {
    return {
      status: 'unknown',
      notice: msg('error.invalidResult'),
      text: originalText('error.invalidResult'),
    }
  }
}

export async function readScreenshot(
  ctx: ClientContext,
  sessionId: string,
  id: string,
  step?: number,
  asset?: string,
) {
  if (step !== undefined && (!Number.isSafeInteger(step) || step < 1))
    throw new MessageError('error.invalidStep')
  if (!asset && !/^[a-f0-9-]{36}$/.test(id))
    throw new MessageError('error.taskId')
  const root = ctx.sessions.list.getSnapshot().byId[sessionId]?.cwd
  const path = asset ? 'docs/reports/env/' + asset : evidencePath(id, step)
  const reply = await readWorkspaceBytes(
    ctx.remote.workspaceFiles,
    sessionId,
    root,
    path,
    5 * 1024 * 1024,
  )
  if (!reply.ok) throw new MessageError('error.stepImage')
  const { data } = reply.value
  const jpeg = asset && /\.jpe?g$/i.test(asset)
  if (
    !(jpeg ? [255, 216, 255] : [137, 80, 78, 71, 13, 10, 26, 10]).every(
      (byte, i) => data[i] === byte,
    )
  )
    throw new MessageError('error.invalidImage')
  return new Blob([data], { type: jpeg ? 'image/jpeg' : 'image/png' })
}
