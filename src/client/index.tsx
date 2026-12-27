import { createMainPanel } from './components/MainPanel'
import { SidebarIcon } from './components/SidebarIcon'
import type { Context } from './dsh/context'

export const inject = [
  'slots',
  'remote',
  'remote.commands',
  'remote.workspaceFiles',
  'sessions',
]
export function apply(ctx: Context) {
  ctx.slots.inject('main', () =>
    ctx.slots.register(
      { name: 'main', key: 'caserelay' },
      createMainPanel(ctx),
    ),
  )
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register(
      {
        name: 'sidebar.panellist',
        id: 'caserelay',
        order: 10,
        label: () => 'CaseRelay',
      },
      SidebarIcon,
    ),
  )
}
