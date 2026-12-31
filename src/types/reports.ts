import type { ReportSource } from '@/shared/report-fields'
import type { RuleMap } from '@/types/cases'
import type { outcomes } from '@/shared/reports'
import type { Acceptance, ExecutionNotes } from '@/types/execution'

// batch 和 original 始终指向首轮验收，previous 指向本次选中的上一份异常报告。
export interface RetestLink {
  batch: string
  original: string
  previous: string
}

export interface BatchPlan {
  title: string
  caseKeys: string[]
  skipped: number
}
export interface Report extends ExecutionNotes {
  batchId?: string
  originalBatchId?: string
  plan?: BatchPlan
  needsPlan?: boolean
  snapshots?: RuleMap
  assets?: Record<number, string>
  source?: ReportSource
  duration?: number
  reportUrl?: string
  testLocation?: string
  attempts?: number
  actualResult?: string
  evidence?: string
  failureReason?: string
  tool?: string
  site?: string
  caseRevision?: string
  retest?: RetestLink
  id: string
  batch: string
  total: number
  started: number
  path: string
  title: string
  environment: string
  platform: string
  status: keyof typeof outcomes
  text: string
  actions: string[]
  expected: string[]
  available: number[]
}

export interface Recording {
  retest?: RetestLink
  requestId?: string
  id: string
  started: number
  batch?: string
  total?: number
  task: Acceptance
}
