import { test } from 'node:test'
import assert from 'node:assert/strict'
import { workspaceActions } from '@/client/dsh/workspaces'
import type { ClientContext } from '@/types/dsh/client'

test('connects the selected workspace, opens only a valid project and releases temporary subscriptions', async () => {
  const events: string[] = []
  let present = false
  const ctx = {
    workspaces: {
      create: async ({ path }: { path: string }) => ({ workspaceId: path }),
    },
    uiWorkspace: {
      connectWorkspace: async (path: string) => path,
      openSession: (id: string) => events.push(id),
    },
    layout: { selectPanel: (key: string) => events.push(key) },
    sessions: {
      retain: () => ({
        ready: Promise.resolve(),
        release: () => events.push('release'),
      }),
      list: { getSnapshot: () => ({ byId: { '/test': { cwd: '/test' } } }) },
    },
    remote: {
      workspaceFiles: {
        list: async () =>
          present
            ? {
                ok: true,
                value: {
                  path: 'config/env',
                  entries: [{ name: 'default.json' }],
                },
              }
            : { ok: false, error: { code: 'workspace-file/not-found' } },
        read: async () => ({
          ok: true,
          value: {
            absolutePath: '/test/config/env/default.json',
            eof: true,
            text: '{"site":"Test"}',
          },
        }),
      },
    },
  } as unknown as ClientContext
  const actions = workspaceActions(ctx)
  await assert.rejects(actions.open('/test'), /未找到项目/)
  assert.deepEqual(events, ['release'])
  present = true
  assert.equal((await actions.open('/test')).site, 'Test')
  assert.deepEqual(events, ['release', '/test', 'caserelay', 'release'])
})
