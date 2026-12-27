import type { Context, EventSource } from './context'
import { probePrompt, readScreenshot } from './probe'

export function createSessionStore(ctx: Context) {
  const list = ctx.sessions.list
  const active = () =>
    Object.values(list.getSnapshot().byId).find(
      (item) => (item.retainedBy.mainView ?? 0) > 0,
    )?.id
  function subscribe(fn: () => void) {
    return list.subscribe(fn)
  }
  function check(sessionId: string): CheckSession | undefined {
    const binding = ctx.sessions.binding(sessionId)
    if (!binding) return
    return {
      sessionId,
      events: binding.eventSource,
      screenshot: (id: string) => readScreenshot(ctx, sessionId, id),
      async send(id: string) {
        if (
          active() !== sessionId ||
          ctx.sessions.binding(sessionId) !== binding
        )
          throw new Error('请重新选择工作区。')
        const reply = await binding.session.prompt(
          [{ type: 'text', text: probePrompt(id) }],
          'queue',
        )
        if (!reply.ok) throw new Error(reply.error?.message || '发送失败')
      },
    }
  }
  return { active, subscribe, check }
}

export interface CheckSession {
  sessionId: string
  events: EventSource
  screenshot(id: string): Promise<Blob>
  send(id: string): Promise<void>
}
