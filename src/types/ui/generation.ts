import { type Notice } from '@/shared/messages'
import type { BatchScope } from '@/types/batch'
import type { CaseOptions } from '@/types/ui/cases'
import type { CaseFields, CaseStore } from '@/types/cases'
import type { CheckSession } from '@/types/execution'
import type { TicketProposal, ReviewRow } from '@/types/generation'

interface GenerationActions {
  back: () => void
  options: CaseOptions
  store: CaseStore
  saved: (message: Notice) => void
  plan: (scope: BatchScope) => void
}

export interface DraftReviewProps extends GenerationActions {
  proposal: TicketProposal
  update: (index: number, values: Partial<ReviewRow>) => void
  reset: () => void
}

export interface GeneratePageProps extends GenerationActions {
  folders: string[]
  session: CheckSession
}

export interface DraftPreviewProps {
  fields: CaseFields
}
