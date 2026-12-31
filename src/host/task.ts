import { MessageError } from '@/shared/messages'
import type { SessionLogOffset } from '@deepseek-ai/dsh-session/types'
import type { ToolExecution } from '@/types/dsh/host'

export async function currentTask(exec: ToolExecution) {
  if (!exec.agent) throw new MessageError('error.taskSession')
  const { session } = exec.agent
  // A turn may span many tool calls. Walk back by pages only as far as its boundary.
  let end: number | undefined = session.seq
  search: while (end === undefined || end > 0) {
    const start = end === undefined ? 0 : Math.max(0, end - 64)
    const events = await session.readEvents(
      start as SessionLogOffset,
      end as SessionLogOffset | undefined,
    )
    if (!events.length) break
    end = start
    for (let i = events.length - 1; i >= 0; i--) {
      const { type, data } = events[i]
      if (type === 'turn/end' || type === 'turn/start') break search
      if (type !== 'user/message' || data.source?.kind !== 'user') continue
      const prompt = data.content
        ?.filter((b) => b.type === 'text')
        .map((b) => b.text)
        .join('')
        .trim()
      const match = prompt?.match(
        /^\[CaseRelay ([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})\] \[(probe|steps:([1-9]\d*)|drafts)\]/,
      )
      if (!match) break search
      return {
        id: match[1],
        jobId: prompt
          ?.slice(match[0].length)
          .match(/^ \[job:([a-f0-9-]{36})\]/)?.[1],
        kind: match[2],
        count: match[3] ? Number(match[3]) : undefined,
      }
    }
  }
  throw new MessageError('error.taskTool')
}
