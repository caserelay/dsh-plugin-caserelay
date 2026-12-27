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
      if (!project.site)
        throw new Error('未找到项目。请选择包含 config/env 的项目根目录。')
      ctx.uiWorkspace.openSession(id)
      ctx.layout.selectPanel('caserelay')
      return project
    })
  }
  const defaultWorkspace = () =>
    recent().find((w) => /[\\/]default-workspace$/.test(w.path))
  function demoLocation(current?: string) {
    const root = defaultWorkspace()?.path ?? current
    if (!root) return '默认工作区 / ' + demoFolder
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
    if (!base) throw new Error('请先在 DSH 中选择一个本地工作区，再体验示例。')
    const target = demoLocation(base.path)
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
