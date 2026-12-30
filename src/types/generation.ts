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

export interface GenerationRequest {
  requestId: string
  id: string
  key: string
  folder: string
  existing: CaseItem[]
  platforms: string[]
}

export interface Draft {
  original?: CaseItem
  fields: CaseFields
}

export interface Proposal {
  drafts: Draft[]
  questions: string[]
}

export interface TicketProposal extends Proposal {
  folder: string
  key: string
}
