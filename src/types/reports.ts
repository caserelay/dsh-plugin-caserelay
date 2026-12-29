import type { outcomes } from '@/shared/reports'
import type { Acceptance, ExecutionNotes } from '@/types/execution'

export interface Report extends ExecutionNotes {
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
  requestId?: string
  id: string
  started: number
  batch?: string
  total?: number
  task: Acceptance
}
