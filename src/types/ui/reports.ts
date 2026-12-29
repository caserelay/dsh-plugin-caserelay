import type { Ref } from 'react'
import type { CheckSession } from '@/types/execution'
import type { Report } from '@/types/reports'

export interface ReportsPageProps {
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
  report: Report
  session: CheckSession
}

export interface ReportRowProps extends ReportBodyProps {
  titleRef?: Ref<HTMLButtonElement>
  openCase: () => void
}

export interface CaseReportsProps {
  reports: Report[]
  session: CheckSession
  expanded?: string
  toggle: (id?: string) => void
}
