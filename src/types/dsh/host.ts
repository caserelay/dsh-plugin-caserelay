import type { SessionLogOffset } from '@deepseek-ai/dsh-session/types'
import type { draftTool } from '@/host/draftTool'
import type { projectCommand } from '@/host/project'
import type { resultTool } from '@/host/resultTool'
import type { EventBlock } from '@/types/dsh/events'

export interface HostContext {
  tools: { register(tool: typeof resultTool | typeof draftTool): () => void }
  commands: {
    register(command: {
      definitionId: string
      name: string
      description: string
      recordInput: false
      handler: typeof projectCommand
    }): () => void
  }
}

export interface ToolExecution {
  agent?: {
    session: {
      readonly header?: { cwd?: string }
      readonly seq?: SessionLogOffset
      readEvents(
        from?: SessionLogOffset,
        to?: SessionLogOffset,
      ): Promise<
        readonly {
          type: string
          data: {
            source?: { kind: string }
            content?: EventBlock[]
          }
        }[]
      >
    }
  }
}

export type CommandInvocation = {
  rawInput: string
  agent: {
    session: { header: { cwd?: string } }
    ctx?: {
      get(key: 'skills'):
        | {
            get(
              name: string,
              options: {
                scope: CommandInvocation['agent']
                cwd: string
                signal: AbortSignal
              },
            ): Promise<{ invocation: { modelInvocable: boolean } } | undefined>
          }
        | undefined
    }
  }
}

export type CommandResult = { kind: 'success' | 'error'; text: string }
