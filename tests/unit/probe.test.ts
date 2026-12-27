import assert from 'node:assert/strict'
import test from 'node:test'
import type { Context } from '../../src/client/dsh/context'
import {
  readRun,
  readScreenshot,
  probePrompt,
  evidencePath,
  type RunEvent,
} from '../../src/client/dsh/probe'
import { requestProject } from '../../src/client/dsh/project'

const id = '27c69f01-5337-4996-a28a-6dd2d14a4943'
const entry = (type: string, data: RunEvent['data']) => ({
  event: { type, data },
})
const prompt = entry('user/message', {
  source: { kind: 'user' },
  content: [{ type: 'text', text: probePrompt(id) }],
})
const reply = (text: string) =>
  entry('assistant/message', { message: { content: [{ type: 'text', text }] } })
const end = (kind = 'completed') => entry('turn/end', { reason: { kind } })
const pass = reply('CaseRelay ' + id + ' PASS\nWhat needs to be done?')

test('tracks the queued probe only through its own turn', () => {
  assert.equal(readRun([pass, end()], id), undefined)
  assert.equal(readRun([end(), prompt], id)?.status, 'running')
  assert.equal(
    readRun([prompt, pass, end(), end('error')], id)?.status,
    'passed',
  )
  assert.equal(readRun([prompt, end(), pass, end()], id)?.status, 'unknown')
  assert.equal(readRun([prompt, pass, end('aborted')], id)?.status, 'cancelled')
  assert.equal(readRun([prompt, end('error')], id)?.status, 'failed')
})

test('requires matching ticket and exact observed value', () => {
  for (const message of [
    'CaseRelay other PASS\nWhat needs to be done?',
    'CaseRelay ' + id + ' PASS\nNot What needs to be done?',
    'PASS',
  ]) {
    assert.equal(
      readRun([prompt, reply(message), end()], id)?.status,
      'unknown',
    )
  }
  assert.deepEqual(
    readRun([prompt, reply('CaseRelay ' + id + ' FAIL\n无法连接'), end()], id),
    { status: 'failed', text: '无法连接' },
  )
})

const sessions = {
  list: { getSnapshot: () => ({ byId: { s: { cwd: '/project' } } }) },
}
test('rejects screenshots outside this task or with invalid PNG data', async () => {
  const file = {
    absolutePath: '/other/' + evidencePath(id),
    data: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    eof: true,
  }
  const ctx = {
    sessions,
    remote: {
      workspaceFiles: { readBytes: async () => ({ ok: true, value: file }) },
    },
  } as unknown as Context
  await assert.rejects(readScreenshot(ctx, 's', id), /无效/)
  file.absolutePath = '/project/' + evidencePath(id)
  assert.equal((await readScreenshot(ctx, 's', id)).type, 'image/png')
  file.data.fill(0)
  await assert.rejects(readScreenshot(ctx, 's', id), /无效/)
})

test('opens projects without chat commands or reading local overrides', async () => {
  const workspaceFiles = {
    list: async () => ({
      ok: true,
      value: {
        path: 'config/env',
        entries: ['default.json', 'development.json', 'local.json'].map(
          (name) => ({ name }),
        ),
      },
    }),
    read: async (_: string, path: string) => {
      assert.ok(!path.includes('local'))
      return {
        ok: true,
        value: {
          absolutePath: '/project/' + path,
          eof: true,
          text: JSON.stringify({
            site: 'Demo',
            baseURL: 'https://example.com/private',
          }),
        },
      }
    },
  }
  const ctx = { sessions, remote: { workspaceFiles } } as unknown as Context
  assert.deepEqual(await requestProject(ctx, 's', 'open'), {
    root: '/project',
    site: 'Demo',
    environments: [{ name: 'development', origin: 'https://example.com' }],
  })
})
