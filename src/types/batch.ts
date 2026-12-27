import type { CaseItem } from '@/types/cases'
import type { Acceptance } from '@/types/execution'

export interface BatchScope {
  title: string
  items: CaseItem[]
  linked?: CaseItem[]
}

export interface BatchRow {
  item: CaseItem
  task?: Acceptance
  reason?: string
}
