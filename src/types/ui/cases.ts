import type { TaskQueue } from '@/client/tasks/queue'
import type { BatchScope } from '@/types/batch'
import type {
  CaseTarget,
  CaseFields,
  CaseItem,
  CaseStore,
  Outline,
} from '@/types/cases'
import type { CheckSession } from '@/types/execution'
import type { Project } from '@/types/project'

export interface CaseReferencesProps {
  item: CaseItem
}

export interface CaseListItemProps {
  item: CaseItem
  stage: string
  checked: boolean
  onCheck: (checked: boolean) => void
  onOpen: () => void
  onEdit: () => void
  onCategory: (category: string) => void
  onTag: (tag: string) => void
}

export interface CaseListPageProps {
  items: CaseItem[]
  errors: string[]
  loading: boolean
  message: string
  scope?: BatchScope
  setScope: (next: BatchScope) => void
  edit: (item: CaseItem | 'new') => void
  scrollToTop: () => void
  resetVersion: number
}

export interface CasePaginationProps {
  page: number
  pages: number
  size: number
  change: (page: number) => void
  resize: (size: number) => void
}

export interface CaseDetailPageProps {
  queue?: TaskQueue
  item: CaseItem
  project: Project
  session?: CheckSession
  back: () => void
  edit: () => void
  promote: () => void
  related: CaseItem[]
  open: (path: string) => void
}

export interface FolderInputProps {
  label: string
  placeholder: string
  options: string[]
  value: string
  onChange: (name: string) => void
  disabled?: boolean
}

export interface CaseTargetProps {
  target: CaseTarget
  folders: string[]
  change: (target: CaseTarget) => void
  locked?: boolean
  busy?: boolean
}

export interface CaseEditorPageProps {
  folders?: string[]
  copy?: boolean
  item?: CaseItem
  draft?: { fields: CaseFields; apply: (fields: CaseFields) => void }
  store: CaseStore
  close: (message?: string, relocated?: boolean) => void
}

export interface StepEditorProps {
  outline: Outline
  update: (next: Outline) => void
}
