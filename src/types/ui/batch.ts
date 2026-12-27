import type { TaskQueue } from '@/client/tasks/queue'
import type { BatchScope } from '@/types/batch'
import type { CheckSession } from '@/types/execution'
import type { Project } from '@/types/project'

export interface BatchPageProps {
  queue?: TaskQueue
  scope: BatchScope
  project: Project
  session?: CheckSession
  back: () => void
  started: () => void
}
