import { msg, renderNotice, type SystemMessage } from '@/shared/messages'
import type {
  EventBlock,
  EventEntry,
  EventSource,
  ToolTurn,
} from '@/types/dsh/events'

function text(blocks?: EventBlock[]) {
  return (
    blocks
      ?.filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join('')
      .trim() || ''
  )
}

function promptIndex(
  entries: readonly EventEntry[],
  id: string,
  requestId?: string,
) {
  for (let i = entries.length - 1; i >= 0; i--) {
    const { type, data } = entries[i].event
    if (type !== 'user/message' || data.source?.kind !== 'user') continue
    // Only older, restored runs lack a DSH submission ID.
    if (
      requestId
        ? data.source.rpcId === requestId
        : text(data.content).startsWith('[CaseRelay ' + id + ']')
    )
      return i
  }
  return -1
}

const relevant = new Set([
  'user/message',
  'turn/start',
  'turn/end',
  'tool/result',
  'tool/ptc-dispatch',
])

// Subscribe before reading. Reconcile the full window on initial load, history
// replacement and revision gaps, even when the most recent delta is just text.
export function observeToolResults(
  events: EventSource,
  refresh: (entries: readonly EventEntry[]) => boolean | void,
) {
  let previous: number | undefined
  let stopped = false
  function update() {
    if (stopped) return
    const { entries, revision, change } = events.getSnapshot()
    const sequential = previous !== undefined && revision === previous + 1
    previous = revision
    if (
      sequential &&
      (change?.kind === 'settle-assistant' ||
        (change?.kind === 'append' &&
          change.entries?.every(({ event }) => !relevant.has(event.type))))
    )
      return
    if (refresh(entries)) stop()
  }
  function stop() {
    if (stopped) return
    stopped = true
    unsubscribe()
  }
  const unsubscribe = events.subscribe(update)
  update()
  return stop
}

function systemResult<T extends 'running' | 'unknown' | 'cancelled' | 'error'>(
  status: T,
  notice: SystemMessage,
) {
  return { status, notice, text: renderNotice(notice) }
}

// Read the turn that admitted the queued request. Only a successful tool
// event can complete it. Assistant text is never interpreted as a result.
export function readToolTurn(
  entries: readonly EventEntry[],
  id: string,
  name: string,
  key: 'caserelayResult' | 'caserelayDrafts',
  requestId?: string,
): ToolTurn | undefined {
  const start = promptIndex(entries, id, requestId)
  // For a truncated turn allow a matching receipt before the next boundary.
  for (let i = start + 1; i < entries.length; i++) {
    const { type, data } = entries[i].event
    if (start < 0 && ['turn/end', 'turn/start', 'user/message'].includes(type))
      return
    if (type === 'turn/start')
      return systemResult('unknown', msg('error.turnEnd'))
    if (type === 'turn/end') {
      const reason = data.reason
      if (reason?.kind === 'aborted' || reason?.kind === 'interrupted')
        return systemResult('cancelled', msg('error.interrupted'))
      // 回合异常只能说明执行未完成，业务失败必须来自用例回执。
      if (reason?.kind !== 'completed') {
        const detail = reason?.error?.message?.replace(/[\r\n]+/g, ' ').trim()
        const title =
          reason?.error?.code === 'TRANSPORT'
            ? 'error.transport'
            : reason?.error?.code === 'TIMEOUT'
              ? 'error.timeout'
              : 'error.turn'
        return systemResult(
          'error',
          msg('notice.turn', {
            reason: msg(title),
            detail:
              detail ||
              reason?.error?.code ||
              reason?.kind ||
              msg('error.unknown'),
          }),
        )
      }
      return systemResult('unknown', msg('error.receipt'))
    }
    if (
      type !== 'tool/result' &&
      !(type === 'tool/ptc-dispatch' && data.name === name)
    )
      continue
    if (
      (data.name && data.name !== name) ||
      data.isError ||
      data.message?.isError
    )
      continue
    const payload = data.meta?.[key]
    if (
      payload &&
      typeof payload === 'object' &&
      'runId' in payload &&
      payload.runId === id
    )
      return { status: 'submitted', payload }
  }
  if (start >= 0) return systemResult('running', msg('status.agentRunning'))
}
