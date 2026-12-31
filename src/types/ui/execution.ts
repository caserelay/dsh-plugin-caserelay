import type { Acceptance, CheckSession } from '@/types/execution'
import type { Environment } from '@/types/project'
import type { ReactNode } from 'react'

export interface ExecutionPromptProps {
  value: string
  onChange: (value: string) => void
  disabled: boolean
  tasks: Acceptance[]
  runId?: string
  batch?: boolean
}

export type RunOptionsProps = { children: ReactNode } & (
  | { fixed: Pick<Acceptance, 'environment' | 'platform'> }
  | {
      environments: Environment[]
      environment: string
      choose: (name: string) => void
      platforms: string[]
      platform: string
      setPlatform: (name: string) => void
    }
)

export interface ConnectionPageProps {
  active: boolean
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
