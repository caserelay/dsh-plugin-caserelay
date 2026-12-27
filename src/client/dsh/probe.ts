import type { Context } from './context'
import { insideWorkspace } from './project'

type Block = { type: string; text?: string }
export interface RunEvent {
  type: string
  data: {
    content?: Block[]
    source?: { kind: string }
    message?: { content: Block[] }
    interrupted?: boolean
    reason?: { kind: string; error?: { message?: string } }
  }
}
export type ProbeResult = {
  status: 'running' | 'passed' | 'failed' | 'cancelled' | 'unknown'
  text: string
}
export const evidencePath = (id: string) => '.caserelay/checks/' + id + '.png'

export function probePrompt(id: string) {
  return `[CaseRelay ${id}] 请用 ego-browser 在 Ego Lite 新建独立任务空间，打开 https://demo.playwright.dev/todomvc/#/，只读核对新增待办输入框的占位文字是否完全等于 What needs to be done?。将本次输入框截图保存为当前工作区下的 ${evidencePath(id)}，必要时创建目录。最后只关闭本次创建的空间。最终回复首行写 CaseRelay ${id} 加一个空格及 PASS 或 FAIL，下一行仅写实际占位文字或失败原因，不加解释或格式。只有核对一致且截图已保存才能报告 PASS。`
}

function text(blocks?: Block[]) {
  return (
    blocks
      ?.filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join('')
      .trim() || ''
  )
}

// A queued prompt belongs to the turn that admits its user/message, not the
// turn running when the request was submitted.
export function readRun(
  entries: readonly { event: RunEvent }[],
  id: string,
): ProbeResult | undefined {
  const start = entries.findIndex(
    ({ event }) =>
      event.type === 'user/message' &&
      event.data.source?.kind === 'user' &&
      text(event.data.content).startsWith('[CaseRelay ' + id + ']'),
  )
  if (start < 0) return
  let answer = ''
  for (let i = start + 1; i < entries.length; i++) {
    const { type, data } = entries[i].event
    if (type === 'turn/start')
      return { status: 'unknown', text: '未收到本次任务的结束事件。' }
    if (type === 'assistant/message' && !data.interrupted) {
      const message = text(data.message?.content)
      if (message) answer = message
    }
    if (type !== 'turn/end') continue
    const reason = data.reason
    if (reason?.kind === 'aborted' || reason?.kind === 'interrupted')
      return { status: 'cancelled', text: '本次任务已中断。' }
    if (reason?.kind !== 'completed')
      return {
        status: 'failed',
        text:
          reason?.error?.message ||
          '任务未完成（' + (reason?.kind || '未知原因') + '）。',
      }
    const [header, ...body] = answer.split(/\r?\n/)
    const marker = header.replaceAll('**', '').replaceAll('`', '').trim()
    const result = body.join('\n').trim()
    if (marker === 'CaseRelay ' + id + ' FAIL')
      return { status: 'failed', text: result || 'Agent 报告检查失败。' }
    if (
      marker === 'CaseRelay ' + id + ' PASS' &&
      result.replace(/^`(.*)`$/, '$1') === 'What needs to be done?'
    )
      return { status: 'passed', text: result }
    return { status: 'unknown', text: answer || 'Agent 没有返回可核对的结果。' }
  }
  return { status: 'running', text: 'Agent 正在执行检查…' }
}

export async function readScreenshot(
  ctx: Context,
  sessionId: string,
  id: string,
) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('无效任务编号。')
  const root = ctx.sessions.list.getSnapshot().byId[sessionId]?.cwd
  const path = evidencePath(id)
  const reply = await ctx.remote.workspaceFiles.readBytes(sessionId, path, {})
  if (!reply.ok) throw new Error('未能读取本次截图，请确认 Agent 已保存文件。')
  const { data, eof, absolutePath } = reply.value
  if (
    !root ||
    !insideWorkspace(root, absolutePath, path) ||
    !eof ||
    data.length > 5 * 1024 * 1024 ||
    ![137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => data[i] === byte)
  )
    throw new Error('截图路径或 PNG 文件无效。')
  return new Blob([data], { type: 'image/png' })
}
