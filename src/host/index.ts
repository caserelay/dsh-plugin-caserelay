import { projectCommand } from './project'

export { projectCommand }

interface Context {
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

export const inject = ['commands']

export function apply(ctx: Context) {
  ctx.commands.register({
    definitionId: '@caserelay/dsh-plugin-caserelay',
    name: 'caserelay',
    description: '打开或创建当前工作区的 CaseRelay 项目',
    recordInput: false,
    handler: projectCommand,
  })
}
