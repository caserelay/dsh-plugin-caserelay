import { dictionaries } from '@/client/i18n'
import { createMainPanel } from '@/client/layouts/MainPanel'
import { createSidebarIcon } from '@/client/layouts/SidebarIcon'
import { createSessionStore } from '@/client/dsh/session'
import type { ClientContext } from '@/types/dsh/client'

export const inject = [
  'locale',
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
  ctx.effect(
    () => ctx.locale.register('caserelay', dictionaries),
    'CaseRelay translations',
  )
  const sessions = createSessionStore(ctx)
  ctx.slots.inject('main', () =>
    ctx.slots.register(
      { name: 'main', key: 'caserelay' },
      createMainPanel(ctx, sessions),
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
      createSidebarIcon(sessions, ctx.locale),
    ),
  )
}
