import { msg, MessageError } from '@/shared/messages'
import { demoFolder } from '@/shared/demo'
import { requestProject, runProjectCommand } from '@/client/dsh/project'
import type { ClientContext, Workspace } from '@/types/dsh/client'

export function workspaceActions(ctx: ClientContext) {
  const recent = () => ctx.workspaces.list.getSnapshot().items
  async function connect<T>(
    workspace: Workspace,
    action: (id: string) => Promise<T>,
  ) {
    const id = await ctx.uiWorkspace.connectWorkspace(workspace.workspaceId)
    const ref = ctx.sessions.retain(id, { source: 'caserelay' })
    try {
      await ref.ready
      return await action(id)
    } finally {
      ref.release()
    }
  }
  async function open(path: string, command = 'open') {
    const workspace = await ctx.workspaces.create({ path })
    return connect(workspace, async (id) => {
      const project = await requestProject(ctx, id, command)
      if (!project.site) throw new MessageError('error.noProject')
      ctx.uiWorkspace.openSession(id)
      ctx.layout.selectPanel('caserelay')
      return project
    })
  }
  const defaultWorkspace = () =>
    recent().find((w) => /[\\/]default-workspace$/.test(w.path))
  function demoLocation(current?: string) {
    const root = defaultWorkspace()?.path ?? current
    if (!root) return msg('notice.demo', { folder: demoFolder })
    return demoPath(root)
  }
  function demoPath(root: string) {
    const sep = root.includes('\\') ? '\\' : '/'
    const folder = root.replace(/[\\/]$/, '')
    return folder.endsWith(sep + demoFolder)
      ? folder
      : folder + sep + demoFolder
  }
  async function demo(current?: string) {
    const base =
      defaultWorkspace() ??
      (current
        ? await ctx.workspaces.create({ path: current })
        : await ctx.workspaces.initializeDefault())
    if (!base) throw new MessageError('error.sample')
    const target = demoPath(base.path)
    if (target === base.path) return open(target)
    await connect(base, (id) => runProjectCommand(ctx, id, 'demo'))
    return open(target)
  }
  return {
    recent,
    open,
    demo,
    demoLocation,
  }
}
