import { type Notice } from '@/shared/messages'
import type { CaseFields, CaseItem } from '@/types/cases'

export interface DraftPayload {
  runId: string
  cases: Record<string, unknown>[]
  questions: string[]
}

export interface JiraTicket {
  key: string
  url: string
}

export interface DraftProgress {
  phase: 'prepare' | 'submit' | 'generate' | 'review'
  message: Notice
  startedAt?: number
}

export interface GenerationRequest {
  startedAt?: number
  requestId: string
  id: string
  key: string
  folder: string
  existing?: CaseItem[]
  unchanged?: (item: CaseItem) => boolean
  platforms: string[]
}

export interface Draft {
  original?: CaseItem
  fields: CaseFields
}

export interface Proposal {
  drafts: Draft[]
  questions: Notice[]
}

export interface ReviewRow extends Draft {
  selected: boolean
  receipt: string
}

export interface TicketProposal extends Proposal {
  id: string
  drafts: ReviewRow[]
  folder: string
  key: string
}
