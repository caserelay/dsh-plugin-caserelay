import type { workspaceActions } from '@/client/dsh/workspaces'

export interface Project {
  root: string
  site?: string
  environments: Environment[]
}

export interface Environment {
  name: string
  origin: string
  baseURL: string
  version?: string
}

export interface EnvironmentDraft {
  name: string
  baseURL: string
  previous: string | null
}

export type WorkspaceActions = ReturnType<typeof workspaceActions>
