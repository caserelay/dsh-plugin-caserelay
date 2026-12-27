import type { Acceptance, CheckSession } from '@/types/execution'
import type { Environment } from '@/types/project'
import type { ReactNode } from 'react'

export interface RunOptionsProps {
  environments: Environment[]
  environment: string
  choose: (name: string) => void
  platforms: string[]
  platform: string
  setPlatform: (name: string) => void
  children: ReactNode
}

export interface ConnectionPageProps {
  session?: CheckSession
  busy: boolean
}

export interface AgentTaskProps {
  task?: Acceptance
  busy?: boolean
  session: CheckSession
}

export interface WaitNoticeProps {
  detach: () => void
  reload: () => void
}

export interface StepEvidenceProps {
  session: CheckSession
  task: Pick<Acceptance, 'actions' | 'count' | 'expected'>
  id: string
}

export interface LiveStepsProps extends StepEvidenceProps {
  started: number
  label: string
}

export interface StepGalleryProps extends StepEvidenceProps {
  available: number[]
  text: string
}

export interface PictureProps {
  onOpen: () => void
  session: CheckSession
  id: string
  step: number
}
