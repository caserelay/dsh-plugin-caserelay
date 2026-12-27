import type { CheckSession } from '@/types/execution'
import type { Report } from '@/types/reports'

export interface ReportsPageProps {
  session: CheckSession
  exceptions: boolean
}

export interface ReportRowProps {
  report: Report
  session: CheckSession
}
