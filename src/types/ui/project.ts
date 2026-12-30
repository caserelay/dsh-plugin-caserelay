import type { TaskQueue } from '@/client/tasks/queue'
import type { TaskActivity } from '@/client/tasks/activity'
import type { CaseStore } from '@/types/cases'
import type { DirectorySlot } from '@/types/dsh/client'
import type { CheckSession } from '@/types/execution'
import type {
  EnvironmentDraft,
  Project,
  WorkspaceActions,
} from '@/types/project'

export interface CaseRelayPanelProps extends DirectorySlot {
  actions: WorkspaceActions
  available: boolean
  request: (command: string) => Promise<Project>
  cases?: CaseStore
  check?: CheckSession
  activity: TaskActivity
}

export interface ProjectNavigationProps {
  queue?: TaskQueue
  busy: boolean
  switchProject: () => void
  refresh: () => void
}

export interface WelcomePageProps extends DirectorySlot {
  current?: Project
  actions: WorkspaceActions
  finish: (project: Project) => void
}

export interface CreateProjectFormProps {
  busy: boolean
  onCreate: (data: { site: string; baseURL: string }) => void
}

export interface EnvironmentsPageProps {
  project: Project
  busy: boolean
  save: (data: EnvironmentDraft) => Promise<void>
}

export interface SidebarIconProps {
  size: number
}
