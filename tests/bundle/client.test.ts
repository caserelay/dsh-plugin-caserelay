import * as React from 'react'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

interface ClientModule {
  id: string
  factory: (require: (name: string) => unknown) => {
    apply(context: {
      effect(setup: () => () => void): void
      locale: {
        register(
          namespace: string,
          dictionaries: Record<string, Record<string, string>>,
        ): () => void
      }
      sessions: { list: object }
      slots: {
        inject(name: string, setup: () => void): void
        register(
          slot: { name: string; key?: string; id?: string },
          view: unknown,
        ): void
      }
    }): void
  }
}

test('Harness loads the client and registers both CaseRelay slots', () => {
  const source = readFileSync('dist/client.js', 'utf8')
  const modules = new Set<string>()
  const slots = new Map<string, string | undefined>()
  let disposed = false
  let dispose: (() => void) | undefined
  const loader = {
    load({ id, factory }: ClientModule) {
      assert.equal(id, '@caserelay/dsh-plugin-caserelay')
      const plugin = factory((name) => {
        modules.add(name)
        return name === 'react' ? React : {}
      })
      plugin.apply({
        effect: (setup) => {
          dispose = setup()
        },
        locale: {
          register(namespace, dict) {
            assert.equal(namespace, 'caserelay')
            for (const language of ['zh', 'en']) {
              const locale = JSON.parse(
                readFileSync('locale/' + language + '.json', 'utf8'),
              )
              assert.deepEqual({ ...dict[language] }, locale.ui)
            }
            return () => {
              disposed = true
            }
          },
        },
        sessions: { list: {} },
        slots: {
          inject: (_, setup) => setup(),
          register: (slot, view) => {
            assert.equal(typeof view, 'function')
            slots.set(slot.name, slot.key ?? slot.id)
          },
        },
      })
    },
  }
  runInNewContext(source, { URL, window: { __ModuleLoader__: loader } })
  assert.deepEqual(
    modules,
    new Set([
      'react',
      'react/jsx-runtime',
      '@deepseek-ai/dsh-client-ui-primitives',
    ]),
  )
  assert.equal(slots.get('main'), 'caserelay')
  dispose?.()
  assert.equal(disposed, true)
  assert.equal(slots.get('sidebar.panellist'), 'caserelay')
})
