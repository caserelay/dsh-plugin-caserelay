import { type Notice } from '@/shared/messages'
import type { dependencyStore } from '@/client/dsh/dependencies'
import type { jobStore } from '@/client/dsh/jobs'
import type { RuleMap } from '@/types/cases'
import type { Dispatch } from '@/types/jobs'
import type { reportStore } from '@/client/dsh/reports'
import type { EventSource } from '@/types/dsh/events'
import type { Environment } from '@/types/project'

export interface Acceptance {
  rules?: RuleMap
  ruleKeys?: string[]
  version?: string
  path: string
  environment: Environment
  platform: string
  title?: string
  extraPrompt?: string
  expected?: string[]
  batch?: { id: string; total: number }
  actions?: string[]
  count: number
}

export interface ExecutionNotes {
  preconditionBlocked?: string
  cleanupIssue?: string
}

export type ProbeResult = ExecutionNotes & {
  notice?: Notice
  status:
    | 'running'
    | 'passed'
    | 'failed'
    | 'error'
    | 'cancelled'
    | 'unknown'
    | 'blocked'
  text: string
}

export type ProbeStatus =
  ProbeResult['status'] | 'sending' | 'queued' | 'loading' | 'detached'

export interface ProbeRun {
  requestId?: string
  id: string
  started: number
  steps?: boolean
  batch?: string
  total?: number
}

export interface ProbeState extends ExecutionNotes {
  notice?: Notice
  status: ProbeStatus
  text: string
}

export interface Receipt extends ExecutionNotes {
  runId: string
  steps: StepResult[]
}

export interface StepResult {
  status: 'PASS' | 'FAIL' | 'BLOCKED'
  actual: string
}

export interface SessionMessage {
  text: string
  files: readonly File[]
}

export interface CheckSession {
  dependencies: ReturnType<typeof dependencyStore>
  sharedTargets(
    folder: string,
  ): Promise<(task: Acceptance) => Acceptance | undefined>
  jobs: ReturnType<typeof jobStore>
  cancelRun(run: Dispatch): Promise<'requested' | 'removed' | 'unconfirmed'>
  reports: ReturnType<typeof reportStore>
  sessionId: string
  events: EventSource
  steps(id: string, count: number): Promise<number[] | undefined>
  screenshot(id: string, step?: number): Promise<Blob>
  watchSteps(
    id: string,
    onChange: () => void,
    signal: AbortSignal,
  ): Promise<void>
  verifyTarget(task: Acceptance): Promise<void>
  send(
    message: string | SessionMessage,
    task?: Acceptance,
    onRequest?: (requestId: string) => void | Promise<void>,
  ): Promise<string>
}
