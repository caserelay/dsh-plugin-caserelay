import { type Notice } from '@/shared/messages'
import type { CaseItem, CaseTarget } from '@/types/cases'
import type { Acceptance } from '@/types/execution'

export interface BatchScope {
  title: string
  items: CaseItem[]
  groupStage?: CaseTarget['stage']
  linked?: CaseItem[]
}

export interface BatchRow {
  item: CaseItem
  task?: Acceptance
  reason?: Notice
}
