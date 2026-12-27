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
    description: '打开或创建当前工作区的 CaseRelay 项目',
    recordInput: false,
    handler: projectCommand,
  })
}
