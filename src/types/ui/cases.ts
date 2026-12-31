import { type Notice } from '@/shared/messages'
import type { TaskQueue } from '@/client/tasks/queue'
import type { ReactNode } from 'react'
import type { caseOptions } from '@/client/utils/caseFilters'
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
  showJira?: boolean
}

export interface CaseListItemProps {
  item: CaseItem
  grouped: boolean
  checked: boolean
  onCheck: (checked: boolean) => void
  onOpen: () => void
  onEdit: () => void
  onDelete: () => Promise<void>
  onCategory: (category: string) => void
  onTag: (tag: string) => void
}

export interface CaseStageListProps {
  rows: CaseItem[]
  renderRow: (item: CaseItem) => ReactNode
  renderGroupAction: (key: string, visible: number) => ReactNode
}

export interface CaseListPageProps {
  session?: CheckSession
  stage?: CaseTarget['stage']
  items: CaseItem[]
  errors: Notice[]
  loading: boolean
  message: Notice
  edit: (item: CaseItem | 'new') => void
  remove: CaseStore['remove']
  scrollToTop: () => void
  resetVersion: number
}

export interface CaseDetailPageProps {
  queue?: TaskQueue
  item: CaseItem
  project: Project
  session?: CheckSession
  back: () => void
  backLabel: string
  edit: () => void
  promote: () => void
  related: CaseItem[]
  open: (path: string) => void
}

export type CaseOptions = ReturnType<typeof caseOptions>

export interface ChoiceInputProps {
  label: string
  help?: string
  placeholder: string
  options: { id: string; label: string }[]
  value: string
  onChange: (name: string) => void
  folder?: boolean
  tags?: { values: string[]; onChange: (tags: string[]) => void }
  disabled?: boolean
}

export interface CaseTargetProps {
  children?: ReactNode
  target: CaseTarget
  folders: string[]
  change: (target: CaseTarget) => void
  locked?: boolean
  busy?: boolean
}

export interface CaseEditorPageProps {
  options: CaseOptions
  folders?: string[]
  copy?: boolean
  item?: CaseItem
  draft?: { fields: CaseFields; apply: (fields: CaseFields) => void }
  store: CaseStore
  close: (message?: Notice, relocated?: boolean) => void
}

export interface StepEditorProps {
  outline: Outline
  update: (next: Outline) => void
}
