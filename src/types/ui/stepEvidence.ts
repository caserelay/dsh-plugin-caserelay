import type {
  Acceptance,
  CheckSession,
  ExecutionNotes,
  StepResult,
} from '@/types/execution'
import type { ReactNode } from 'react'

export interface StepEvidenceProps {
  session: CheckSession
  task: Pick<Acceptance, 'actions' | 'count' | 'expected'>
  id: string
}

export interface LiveStepsProps extends StepEvidenceProps {
  started: number
  label: string
}

export interface StepGalleryProps extends StepEvidenceProps, ExecutionNotes {
  available: number[]
  text: string
  systemNote?: boolean
}

export type StepSelection = number | 'all' | 'precondition'

export interface StepDetailsProps {
  notRun?: boolean
  action?: string
  expected?: string
  result?: StepResult
}

interface StepRow extends StepDetailsProps {
  step: number
}

export interface StepSwitchProps {
  rows: StepRow[]
  current: StepSelection
  requested: StepSelection
  preconditionBlocked: boolean
  select: (step: StepSelection) => void
}

export interface StepOverviewProps {
  rows: StepRow[]
  available: number[]
  select: (step: number) => void
}

interface StepNavigation extends StepRow {
  target: number
  count: number
  available: number[]
  select: (step: number) => void
}

export interface PictureProps {
  src?: string
  error: boolean
  id: string
  steps?: StepNavigation
}

export interface StepPreviewProps {
  steps: StepNavigation
  children: ReactNode
  close: () => void
}
