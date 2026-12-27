import assert from 'node:assert/strict'
import { test } from 'node:test'

type Host = typeof import('@/host/index')
type HostContext = Parameters<Host['apply']>[0]
type Command = Parameters<HostContext['commands']['register']>[0]

test('Host bundle exports the plugin and registers the project command', async () => {
  const host: Host = await import(
    new URL('../../dist/host.js', import.meta.url).href
  )
  let command: Command | undefined
  const tools: string[] = []
  host.apply({
    tools: {
      register(value) {
        tools.push(value.name)
        return () => {}
      },
    },
    commands: {
      register(value) {
        command = value
        return () => {}
      },
    },
  })
  assert.deepEqual(tools.sort(), [
    'caserelay_submit_drafts',
    'caserelay_submit_result',
  ])
  assert.ok(command)
  assert.equal(command.recordInput, false)
  assert.equal(command.name, 'caserelay')
  assert.equal(typeof host.projectCommand, 'function')
  assert.equal(command.handler, host.projectCommand)
})
