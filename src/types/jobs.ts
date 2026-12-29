import type { Acceptance, CheckSession } from '@/types/execution'
import type { Report } from '@/types/reports'
import type { TaskQueue } from '@/client/tasks/queue'
import type { BusinessRule } from '@/types/cases'

export interface Dispatch {
  id: string
  started: number
  sessionId: string
  requestId: string
}

export interface JobRow {
  path: string
  title: string
  reason?: string
  task?: Acceptance
  run?: Dispatch
  status?: Report['status']
}

export interface Job {
  rules?: Record<string, BusinessRule>
  id: string
  title: string
  created: number
  revision: number
  kind: 'single' | 'batch'
  extraPrompt?: string
  state: 'running' | 'paused' | 'finished' | 'stopped'
  note: string
  rows: JobRow[]
}

export interface QueueSnapshot {
  jobs: Job[]
  scheduled: string[]
  reports: Record<string, Report>
  error: string
  loading: boolean
}
export interface TaskViewProps {
  queue: TaskQueue
  session: CheckSession
}
export interface TaskCardProps extends TaskViewProps {
  job: Job
}
export interface TaskResultProps {
  queue: TaskQueue
  session: CheckSession
  row: JobRow
  report?: Report
}

export interface CaseExecutionProps extends TaskViewProps {
  task?: Acceptance
}
