import type { BatchScope } from '@/types/batch'
import type { CaseOptions } from '@/types/ui/cases'
import type { CaseFields, CaseStore } from '@/types/cases'
import type { CheckSession } from '@/types/execution'
import type { TicketProposal } from '@/types/generation'

interface GenerationActions {
  options: CaseOptions
  store: CaseStore
  saved: (message: string) => void
  plan: (scope: BatchScope) => void
}

export interface DraftReviewProps extends GenerationActions {
  proposal: TicketProposal
  reset: () => void
}

export interface GeneratePageProps extends GenerationActions {
  folders: string[]
  session: CheckSession
  back: () => void
}

export interface DraftPreviewProps {
  fields: CaseFields
}
