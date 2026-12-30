import type { FileUploadService } from '@deepseek-ai/dsh-client-file-upload/client'
import type {
  SessionState,
  SessionStateRequest,
} from '@deepseek-ai/dsh-api-session-controller/types'
import type { ISession } from '@deepseek-ai/dsh-api-session-controller/client'
import type {
  WorkspaceDirectoryEntry,
  WorkspaceDirectoryListing,
  WorkspaceFileBytes,
  WorkspaceFileRange,
  WorkspaceByteReadOptions,
  WorkspaceFileStat,
  WorkspaceFileText,
  WorkspaceFileWatchFrame,
  WorkspaceLocation,
} from '@deepseek-ai/dsh-api-workspace-files/types'
import type { EventSource } from '@/types/dsh/events'
import type { ReactNode } from 'react'

export type Reply<T> = Promise<
  | { ok: false; error: { message: string; code?: string } }
  | { ok: true; value: T }
>

export type Session = {
  id: string
  cwd?: string
  retainedBy: { mainView?: number }
}

export interface Workspace {
  workspaceId: string
  path: string
  title: string
}

export interface DirectorySlot {
  renderFactorySlot(
    name: 'directory.browser',
    props: {
      open: boolean
      busy: boolean
      onPicked(path: string): void
      onCancel(): void
      onError(message: string): void
    },
    options: { fallback: ReactNode },
  ): ReactNode
}

export interface ClientContext {
  fileUpload: Pick<FileUploadService, 'upload'>
  layout: { selectPanel(id: string): void }
  workspaces: {
    list: { getSnapshot(): { items: readonly Workspace[] } }
    create(input: { path: string }): Promise<Workspace>
    initializeDefault(): Promise<Workspace | undefined>
  }
  uiWorkspace: {
    connectWorkspace(workspaceId: string): Promise<string>
    openSession(id: string): void
  }
  slots: {
    inject(name: string, setup: () => unknown): void
    register(options: Record<string, unknown>, component: unknown): unknown
  }
  remote: {
    session: {
      state(request: SessionStateRequest): Reply<SessionState>
    }
    commands: {
      execute(
        id: string,
        command: string,
        attachments: never[],
      ): Reply<{ result: { kind: string; text?: string } } | undefined>
    }
    workspaceFiles: {
      stat(id: string, location: WorkspaceLocation): Reply<WorkspaceFileStat>
      list(
        id: string,
        location: WorkspaceLocation,
      ): Reply<WorkspaceDirectoryListing>
      read(
        id: string,
        location: WorkspaceLocation,
        range: WorkspaceFileRange,
      ): Reply<WorkspaceFileText>
      readBytes(
        id: string,
        location: WorkspaceLocation,
        options: WorkspaceByteReadOptions,
      ): Reply<WorkspaceFileBytes<Uint8Array<ArrayBuffer>>>
      changes?(
        id: string,
        location: WorkspaceLocation,
        signal: AbortSignal,
      ): AsyncIterable<WorkspaceFileWatchFrame>
    }
  }
  sessions: {
    retain(
      id: string,
      options: { source: string },
    ): { ready: Promise<unknown>; release(): void }
    list: {
      getSnapshot(): { byId: Record<string, Session> }
      subscribe(fn: () => void): () => void
    }
    binding(id: string):
      | {
          eventSource: EventSource
          session: Pick<
            ISession,
            | 'sessionId'
            | 'beginSubmission'
            | 'prompt'
            | 'cancel'
            | 'updateQueue'
          >
        }
      | undefined
  }
}

export type FileEntry = WorkspaceDirectoryEntry
