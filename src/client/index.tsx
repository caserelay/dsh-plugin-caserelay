import { createMainPanel } from '@/client/layouts/MainPanel'
import { SidebarIcon } from '@/client/layouts/SidebarIcon'
import type { ClientContext } from '@/types/dsh/client'

export const inject = [
  'slots',
  'remote',
  'remote.commands',
  'remote.session',
  'remote.workspaceFiles',
  'sessions',
  'fileUpload',
  'workspaces',
  'uiWorkspace',
  'layout',
]
export function apply(ctx: ClientContext) {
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
