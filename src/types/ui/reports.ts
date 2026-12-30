import type { ReactNode } from 'react'
import type { Job } from '@/types/jobs'
import type { TaskQueue } from '@/client/tasks/queue'
import type { RetestIndex } from '@/shared/retests'
import type { CheckSession } from '@/types/execution'
import type { Report } from '@/types/reports'

export interface ReportsPageProps {
  queue: TaskQueue
  session: CheckSession
  exceptions: boolean
  scrollToTop: () => void
}

export interface ReportPageOptions {
  query: string
  exceptions: boolean
  requested: number
  size: number
  targetId?: string
}

export interface ReportBodyProps {
  issueActions?: ReactNode
  report: Report
  session: CheckSession
}

export interface ReportSelection {
  selected: ReadonlySet<Report>
  toggle: (reports: Report[], checked: boolean) => void
}

export interface ReportGroupProps extends Omit<
  ReportsPageProps,
  'scrollToTop'
> {
  index: RetestIndex
  rows: Report[]
  visible: Report[]
  selection: ReportSelection
  targetId?: string
  expand?: boolean
  jump: (id: string) => void
}

export interface CaseReportsProps {
  jobs: Job[]
  reports: Report[]
  session: CheckSession
  expanded?: string
  toggle: (id?: string) => void
}
