import type { TaskQueue } from '@/client/tasks/queue'
import type { paths } from '@/client/router/routes'
import type { CaseItem, CaseStore } from '@/types/cases'
import type { CheckSession } from '@/types/execution'
import type { EnvironmentDraft, Project } from '@/types/project'

export type Page = keyof typeof paths

export type CaseOrigin =
  | {
      page: 'tasks'
      jobId: string
      rowPath?: string
      historyPage: number
      pageSize: number
    }
  | { page: 'reports' | 'exceptions'; reportId: string; expand?: boolean }

export interface CaseRoutesProps {
  queue?: TaskQueue
  store: CaseStore
  project: Project
  session?: CheckSession
  scrollToTop: () => void
}

export interface ProjectRoutesProps {
  queue?: TaskQueue
  project: Project
  cases?: CaseStore
  session?: CheckSession
  busy: boolean
  scrollToTop: () => void
  save: (draft: EnvironmentDraft) => Promise<void>
}

export interface EditDraft {
  copy?: boolean
  item: CaseItem
  from: string
  origin?: CaseOrigin
}
