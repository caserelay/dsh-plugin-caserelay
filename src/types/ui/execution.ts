import type { Acceptance, CheckSession } from '@/types/execution'
import type { Environment } from '@/types/project'
import type { ReactNode } from 'react'

export interface ExecutionPromptProps {
  value: string
  onChange: (value: string) => void
  disabled: boolean
  task?: Acceptance
  runId?: string
  batch?: boolean
}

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
