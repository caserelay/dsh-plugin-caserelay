import { type Notice } from '@/shared/messages'
import type { Acceptance, CheckSession } from '@/types/execution'
import type { CaseHistory, RetestIndex } from '@/shared/retests'
import type { Report, RetestLink, BatchPlan } from '@/types/reports'
import type { TaskQueue } from '@/client/tasks/queue'
import type { BusinessRule } from '@/types/cases'

export interface Dispatch {
  id: string
  started: number
  sessionId: string
  requestId: string
}

export interface JobRow {
  retest?: RetestLink
  path: string
  title: string
  reason?: Notice
  task?: Acceptance
  run?: Dispatch
  status?: Report['status']
}

export interface Job {
  sharedPlan?: BatchPlan
  // 仅单条重新执行使用，指向本次重跑所依据的上一轮任务。
  rerunOf?: string
  reuseRules?: boolean
  rules?: Record<string, BusinessRule>
  id: string
  title: string
  created: number
  revision: number
  kind: 'single' | 'batch'
  extraPrompt?: string
  state: 'running' | 'paused' | 'finished' | 'stopped'
  note: Notice
  rows: JobRow[]
}

export interface QueueSnapshot {
  jobs: Job[]
  scheduled: string[]
  reports: Record<string, Report>
  error: Notice | Notice[]
  loading: boolean
}
export interface TaskViewProps {
  queue: TaskQueue
  session: CheckSession
}
export interface TaskCardProps extends TaskViewProps {
  index: RetestIndex
  job: Job
}
export interface TaskResultProps {
  showStatus?: boolean
  history?: CaseHistory
  queue: TaskQueue
  session: CheckSession
  row: JobRow
  report?: Report
}

export interface CaseExecutionProps extends TaskViewProps {
  tasks: Acceptance[]
}
