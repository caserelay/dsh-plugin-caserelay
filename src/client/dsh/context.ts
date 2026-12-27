import type { RunEvent } from './probe'
type Reply<T> = Promise<
  | { ok: false; error: { message: string; code?: string } }
  | { ok: true; value: T }
>
type Session = { id: string; cwd?: string; retainedBy: { mainView?: number } }
export interface EventSource {
  getSnapshot(): {
    change?: { kind: string; entries?: readonly { event: RunEvent }[] }
    entries: readonly { event: RunEvent }[]
  }
  subscribe(fn: () => void): () => void
}
export interface Context {
  slots: {
    inject(name: string, setup: () => unknown): void
    register(options: Record<string, unknown>, component: unknown): unknown
  }
  remote: {
    commands: {
      execute(
        id: string,
        command: string,
        attachments: never[],
      ): Reply<{ result: { kind: string; text?: string } } | undefined>
    }
    workspaceFiles: {
      list(
        id: string,
        path: string,
      ): Reply<{
        path: string
        entries: { name: string }[]
        truncated: boolean
      }>
      read(
        id: string,
        path: string,
        range: object,
      ): Reply<{ text: string; eof: boolean; absolutePath: string }>
      readBytes(
        id: string,
        path: string,
        options: object,
      ): Reply<{
        data: Uint8Array<ArrayBuffer>
        eof: boolean
        absolutePath: string
      }>
    }
  }
  sessions: {
    list: {
      getSnapshot(): { byId: Record<string, Session> }
      subscribe(fn: () => void): () => void
    }
    binding(id: string):
      | {
          eventSource: EventSource
          session: {
            prompt(
              parts: { type: string; text: string }[],
              mode: 'queue',
            ): Promise<{ ok: boolean; error?: { message: string } }>
          }
        }
      | undefined
  }
}
