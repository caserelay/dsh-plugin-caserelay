import { resultTool } from '@/host/resultTool'
import { parseReceipt } from '@/shared/result'
import { acceptancePrompt } from '@/client/dsh/acceptance'
import assert from 'node:assert/strict'
import test from 'node:test'

import {
  readRun,
  readScreenshot,
  probePrompt,
  evidencePath,
  evidenceSteps,
} from '@/client/dsh/probe'
import { requestProject, workspaceLocation } from '@/client/dsh/project'
import type { WorkspaceLocation } from '@deepseek-ai/dsh-api-workspace-files/types'
import type { ClientContext } from '@/types/dsh/client'
import type { RunEvent } from '@/types/dsh/events'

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
const probeValue = 'What needs to be done?'
const success = { status: 'PASS' as const, actual: probeValue }
function receipt(steps: unknown[], type = 'tool/result') {
  return entry(type, {
    name: resultTool.name,
    meta: { caserelayResult: { runId: id, steps } },
  })
}
const pass = receipt([success])

test('前置阻塞只接受空步骤和原因，连接检查不能借用验收字段', () => {
  const preconditionBlocked = '已有其他待办，无法隔离'
  const raw = { runId: id, steps: [], preconditionBlocked }
  const event = entry('tool/result', {
    name: resultTool.name,
    meta: { caserelayResult: raw },
  })
  assert.deepEqual(readRun([event, end()], id, 3), {
    status: 'blocked',
    text: '',
    preconditionBlocked,
  })
  assert.throws(() => parseReceipt(raw))
  assert.throws(() => parseReceipt({ ...raw, preconditionBlocked: ' ' }, 3))
  assert.throws(() => parseReceipt({ ...raw, steps: [success] }, 3))
  assert.throws(() => parseReceipt({ runId: id, steps: [] }, 3))
  const stop = { status: 'BLOCKED', actual: '弹窗遮挡' }
  assert.throws(() => parseReceipt({ runId: id, steps: [stop, stop] }, 3))
  assert.equal(
    readRun([receipt([success, stop]), end()], id, 3)?.status,
    'blocked',
  )
})

test('清理异常阻止整条用例通过，保留已通过步骤的实际观察', () => {
  const cleanupIssue = '离线，新增记录未删除'
  const event = entry('tool/result', {
    name: resultTool.name,
    meta: { caserelayResult: { runId: id, steps: [success], cleanupIssue } },
  })
  assert.deepEqual(readRun([event, end()], id, 1), {
    status: 'blocked',
    text: '1. PASS ' + probeValue,
    cleanupIssue,
  })
  assert.equal(readRun([event, end()], id)?.status, 'unknown')
})

test('probe tracks its own turn and accepts the tool result before chat ends', () => {
  assert.equal(readRun([end(), prompt], id)?.status, 'running')
  assert.equal(readRun([prompt, pass], id)?.status, 'passed')
  assert.equal(
    readRun([prompt, pass, reply('检查完成。'), end()], id)?.status,
    'passed',
  )
  assert.equal(readRun([prompt, end(), pass], id)?.status, 'unknown')
  assert.equal(readRun([prompt, end('aborted')], id)?.status, 'cancelled')
  assert.equal(readRun([prompt, end('error')], id)?.status, 'error')
})

test('模型请求重试不结束任务，回合异常不覆盖已提交的用例回执', () => {
  const retry = entry('llm/retry', {})
  const error = entry('turn/end', {
    reason: {
      kind: 'error',
      error: { code: 'TIMEOUT', message: 'stream idle timeout' },
    },
  })
  assert.equal(readRun([prompt, retry], id)?.status, 'running')
  assert.equal(readRun([prompt, retry, error], id)?.status, 'error')
  assert.equal(readRun([prompt, retry, pass, error], id)?.status, 'passed')
  const fail = receipt([
    { status: 'FAIL', actual: 'DeepSeek Messages transport failed' },
  ])
  assert.equal(readRun([prompt, fail, error], id, 1)?.status, 'failed')
})
test('chat cannot spoof a result and failed or invalid tool calls never pass', () => {
  const fake = reply('CaseRelay ' + id + ' PASS\n' + probeValue)
  for (const event of [
    fake,
    receipt([{ status: 'PASS', actual: 'wrong' }]),
    entry('tool/result', {
      ...pass.event.data,
      message: { content: [], isError: true },
    }),
    entry('tool/ptc-dispatch', { ...pass.event.data, name: 'other' }),
    receipt([success], 'assistant/message'),
  ]) {
    assert.equal(readRun([prompt, event, end()], id)?.status, 'unknown')
  }
  assert.deepEqual(
    readRun(
      [prompt, receipt([{ status: 'FAIL', actual: '无法连接' }]), end()],
      id,
    ),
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
  } as unknown as ClientContext
  await assert.rejects(readScreenshot(ctx, 's', id), /无效/)
  file.absolutePath = '/project/' + evidencePath(id)
  assert.equal((await readScreenshot(ctx, 's', id)).type, 'image/png')
  file.data.fill(0)
  await assert.rejects(readScreenshot(ctx, 's', id), /无效/)
})

test('拒绝超限、截断或路径不匹配的截图时不展开 Blob', async (t) => {
  const path = '/project/' + evidencePath(id)
  const data = new Blob([new Uint8Array(5 * 1024 * 1024 + 1)])
  const read = t.mock.method(data, 'arrayBuffer')
  const file = { absolutePath: path, data, eof: true }
  const ctx = {
    sessions,
    remote: {
      workspaceFiles: { readBytes: async () => ({ ok: true, value: file }) },
    },
  } as unknown as ClientContext
  await assert.rejects(readScreenshot(ctx, 's', id), /文件过大/)
  file.eof = false
  await assert.rejects(readScreenshot(ctx, 's', id), /不完整/)
  file.eof = true
  file.absolutePath = '/other/' + evidencePath(id)
  await assert.rejects(readScreenshot(ctx, 's', id), /路径无效/)
  assert.equal(read.mock.callCount(), 0)
})

test('addresses local files with DSH 0.4 absolute workspace locations', () => {
  assert.deepEqual(workspaceLocation('D:\\测试 目录\\', 'config/env'), {
    path: 'D:\\测试 目录\\config\\env',
  })
  assert.deepEqual(workspaceLocation('/', 'docs/cases'), {
    path: '/docs/cases',
  })
  assert.throws(() => workspaceLocation(undefined, 'docs/cases'))
  for (const path of [
    '../outside',
    'docs/../other',
    'C:/outside',
    '/other',
    '..\\other',
  ])
    assert.throws(() => workspaceLocation('/project', path))
})

test('opens projects without chat commands or reading local overrides', async () => {
  const workspaceFiles = {
    list: async (_: string, location: WorkspaceLocation) => {
      assert.deepEqual(location, { path: '/project/config/env' })
      return {
        ok: true,
        value: {
          path: 'config/env',
          entries: ['default.json', 'development.json', 'local.json'].map(
            (name) => ({ name }),
          ),
        },
      }
    },
    read: async (_: string, { path }: WorkspaceLocation) => {
      assert.ok(!path.includes('local'))
      return {
        ok: true,
        value: {
          absolutePath: path,
          eof: true,
          text: JSON.stringify({
            site: 'Demo',
            baseURL: 'https://example.com/private',
          }),
        },
      }
    },
  }
  const ctx = {
    sessions,
    remote: { workspaceFiles },
  } as unknown as ClientContext
  assert.deepEqual(await requestProject(ctx, 's', 'open'), {
    root: '/project',
    site: 'Demo',
    environments: [
      {
        name: 'development',
        origin: 'https://example.com',
        baseURL: 'https://example.com/private',
      },
    ],
  })
})

test('Host validates session, task and observations for native and program calls', async () => {
  const content = acceptancePrompt(id, {
    path: 'jira/TEST-123/CASE-0001.md',
    environment: {
      name: 'dev',
      origin: 'https://example.com',
      baseURL: 'https://example.com',
    },
    platform: 'pc',
    count: 2,
  })
  assert.ok(
    content.includes(resultTool.name) && !content.includes('最终回复首行'),
  )
  const task = entry('user/message', {
    source: { kind: 'user' },
    content: [{ type: 'text', text: content }],
  })
  const exec = { agent: { session: { readEvents: async () => [task.event] } } }
  const args = {
    runId: id,
    steps: [success, { status: 'PASS' as const, actual: '计数为 1' }],
  }
  await assert.rejects(resultTool.execute(args, {}))
  await assert.rejects(
    resultTool.execute({ ...args, runId: crypto.randomUUID() }, exec),
  )
  await assert.rejects(resultTool.execute({ ...args, steps: [success] }, exec))
  await assert.rejects(
    resultTool.execute(
      { ...args, steps: [{ status: 'FAIL', actual: ' ' }] },
      exec,
    ),
  )
  await assert.rejects(
    resultTool.execute(args, {
      agent: { session: { readEvents: async () => [task.event, end().event] } },
    }),
  )
  assert.equal(await resultTool.execute(args, exec), true)
  const meta = resultTool.output.presentationMeta(args)
  for (const type of ['tool/result', 'tool/ptc-dispatch']) {
    const event = entry(type, { meta, name: resultTool.name })
    assert.equal(
      readRun([task, event, reply('自由回复'), end()], id, 2)?.status,
      'passed',
    )
  }
  assert.equal(
    readRun([task, receipt([{ status: 'BLOCKED', actual: '无数据' }])], id, 2)
      ?.status,
    'blocked',
  )
  assert.equal(
    readRun(
      [task, receipt([success, { status: 'FAIL', actual: '未更新' }])],
      id,
      2,
    )?.status,
    'failed',
  )
})

test('session refuses stale case or environment before sending a task', async () => {
  const { createSessionStore } = await import('@/client/dsh/session')
  let stale = ''
  let sent = 0
  const binding = {
    session: {
      beginSubmission: () => ({ requestId: 'rpc-1', abandon() {} }),
      prompt: async (
        _: unknown,
        mode: string,
        signal: unknown,
        requestId: string,
      ) => {
        assert.equal(mode, 'queue')
        assert.equal(signal, undefined)
        assert.equal(requestId, 'rpc-1')
        sent++
        return { ok: true }
      },
    },
  }
  const ctx = {
    sessions: {
      binding: () => binding,
      list: {
        getSnapshot: () => ({
          byId: {
            s: { id: 's', cwd: '/project', retainedBy: { mainView: 1 } },
          },
        }),
      },
    },
    remote: {
      workspaceFiles: {
        stat: async (_: string, { path }: WorkspaceLocation) => ({
          ok: true,
          value: {
            absolutePath: path,
            version: path === '/project/' + stale ? 'changed' : 'v1',
          },
        }),
      },
    },
  } as unknown as ClientContext
  const session = createSessionStore(ctx).check('s')!
  const task = {
    path: 'jira/QA-1/CASE-0001.md',
    version: 'v1',
    platform: 'pc',
    count: 1,
    environment: {
      name: 'ft',
      origin: 'https://example.org',
      baseURL: 'https://example.org/',
      version: 'v1',
    },
  }
  assert.equal(
    await session.send('test', task, (id) => {
      assert.equal(sent, 0)
      assert.equal(id, 'rpc-1')
    }),
    'rpc-1',
  )
  for (stale of ['docs/cases/' + task.path, 'config/env/ft.json'])
    await assert.rejects(session.send('test', task), /重新读取/)
  assert.equal(sent, 1)
})

test('only count numbered PNG files for the current steps in order', () => {
  const entries = [
    '3.png',
    '1.png',
    '1.png',
    '0.png',
    '02.png',
    '4.png',
    'temp.png',
  ].map((name) => ({ name, type: 'file' as const }))
  assert.deepEqual(
    evidenceSteps([...entries, { type: 'directory', name: '2.png' }], 3),
    [1, 3],
  )
  assert.equal(evidencePath(id, 2), '.caserelay/checks/' + id + '/2.png')
  assert.equal(evidencePath(id), '.caserelay/checks/' + id + '.png')
})

test('recover nine-step tool result after the prompt leaves the event window', () => {
  const steps = Array.from({ length: 9 }, () => ({
    status: 'PASS',
    actual: '已核对',
  }))
  const result = receipt(steps)
  assert.equal(readRun([result, end()], id, 9)?.status, 'passed')
  assert.equal(
    readRun([result, end()], id, 9)?.text,
    steps.map((s, i) => i + 1 + '. PASS ' + s.actual).join('\n'),
  )
  assert.equal(readRun([result, end()], id, 10)?.status, 'unknown')
  assert.equal(readRun([end(), result, end()], id, 9), undefined)
  assert.equal(readRun([result, end()], crypto.randomUUID(), 9), undefined)
})
