import { type SystemMessage } from '@/shared/messages'
import type {
  SessionEventChange,
  SessionEventWindow,
} from '@deepseek-ai/dsh-api-session-controller/client'
export interface EventSource {
  getSnapshot(): {
    revision?: SessionEventWindow['revision']
    change?: {
      kind: SessionEventChange['kind']
      entries?: readonly EventEntry[]
    }
    entries: readonly EventEntry[]
  }
  subscribe(fn: () => void): () => void
}

export interface EventEntry {
  event: RunEvent
}

export interface RunEvent {
  time?: number
  type: string
  data: {
    content?: EventBlock[]
    source?: { kind: string; rpcId?: string }
    message?: { content: EventBlock[]; isError?: boolean }
    meta?: { caserelayResult?: unknown; caserelayDrafts?: unknown }
    isError?: boolean
    name?: string
    reason?: { kind: string; error?: { code?: string; message?: string } }
  }
}

export type EventBlock = { type: string; text?: string }

export type ToolTurn =
  | { status: 'submitted'; payload: unknown }
  | {
      status: 'running' | 'unknown' | 'error' | 'cancelled'
      text: string
      notice: SystemMessage
    }
