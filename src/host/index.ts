import { dictionaries } from '@/shared/messages'
import { draftTool } from '@/host/draftTool'
import { resultTool } from '@/host/resultTool'
import { projectCommand } from '@/host/project'
import type { HostContext } from '@/types/dsh/host'

export { projectCommand }

export const inject = ['commands', 'tools']

export function apply(ctx: HostContext) {
  ctx.tools.register(resultTool)
  ctx.tools.register(draftTool)
  ctx.commands.register({
    definitionId: '@caserelay/dsh-plugin-caserelay',
    name: 'caserelay',
    description: dictionaries.en['command.description'],
    recordInput: false,
    handler: projectCommand,
  })
}
