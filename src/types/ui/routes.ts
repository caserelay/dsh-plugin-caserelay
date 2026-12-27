import type { TaskQueue } from '@/client/tasks/queue'
import type { paths } from '@/client/router/routes'
import type { BatchScope } from '@/types/batch'
import type { CaseItem, CaseStore } from '@/types/cases'
import type { CheckSession } from '@/types/execution'
import type { EnvironmentDraft, Project } from '@/types/project'

export type Page = keyof typeof paths

export interface CaseRoutesProps {
  queue?: TaskQueue
  scope?: BatchScope
  changeScope: (scope?: BatchScope) => void
  store: CaseStore
  project: Project
  session?: CheckSession
  scrollToTop: () => void
}

export interface ProjectRoutesProps {
  project: Project
  cases?: CaseStore
  session?: CheckSession
  scope?: BatchScope
  changeScope: (scope?: BatchScope) => void
  busy: boolean
  scrollToTop: () => void
  save: (draft: EnvironmentDraft) => Promise<void>
}

export interface EditDraft {
  copy?: boolean
  item: CaseItem
  from: string
}
