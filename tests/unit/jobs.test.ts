import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setImmediate as flush } from 'node:timers/promises'
import { planJob, TaskQueue } from '@/client/tasks/queue'
import { acceptancePrompt } from '@/client/dsh/acceptance'
import { createSessionStore } from '@/client/dsh/session'
import { saveJob } from '@/host/jobs'
import { resultTool } from '@/host/resultTool'
import { parseJob } from '@/shared/jobs'
import type { Job } from '@/types/jobs'
import type { CheckSession, Acceptance } from '@/types/execution'
import type { ClientContext } from '@/types/dsh/client'
import type { Report } from '@/types/reports'

function row(index: number) {
  const path = 'jira/TEST-1/CASE-000' + index + '.md'
  const title = '用例' + index
  const task = {
    path,
    title,
    count: 1,
    version: 'case-v1',
    platform: 'pc',
    actions: ['打开页面'],
    expected: ['显示内容'],
    environment: {
      name: 'pre',
      version: 'env-v1',
      origin: 'https://demo.example',
      baseURL: 'https://demo.example/path?private=secret',
    },
  }
  return { path, title, task }
}

function fixture() {
  const jobs = new Map<string, Job>()
  const receipts = new Map<string, unknown>()
  const reports = new Map<string, Report>()
  const sent: string[] = []
  const cancelled: string[] = []
  const session = {
    sessionId: 's1',
    events: { getSnapshot: () => ({ entries: [] }), subscribe: () => () => {} },
    jobs: {
      load: async () => ({ jobs: [...jobs.values()], errors: [] }),
      save: async (job: Job) => {
        assert.equal(job.revision, (jobs.get(job.id)?.revision || 0) + 1)
        jobs.set(job.id, structuredClone(parseJob(job)))
      },
      receipt: async (id: string) => receipts.get(id),
    },
    reports: {
      load: async () => ({ reports: [...reports.values()], errors: [] }),
      save: async (r: Report) => {
        reports.set(r.id, r)
      },
    },
    async send(
      text: string,
      task: Acceptance,
      checkpoint: (rpc: string) => Promise<void>,
    ) {
      const rpc = crypto.randomUUID()
      await checkpoint(rpc)
      const job = jobs.get(task.batch!.id)!
      const run = job.rows.find((r) => r.path === task.path)!.run!
      assert.equal(run.requestId, rpc)
      assert.ok(text.includes('[job:' + job.id + ']'))
      sent.push(task.path)
      return rpc
    },
    async cancelRun(run: { id: string }) {
      cancelled.push(run.id)
      return true
    },
  } as unknown as CheckSession
  return { session, jobs, receipts, reports, sent, cancelled }
}

test('pause finishes only the current row, restore reconciles a late receipt, stop prevents further dispatch', async (t) => {
  const { session, jobs, receipts, reports, sent, cancelled } = fixture()
  const q = new TaskQueue(session)
  const off = q.connect()
  t.after(off)
  await flush()
  const rows = [
    row(1),
    row(2),
    row(3),
    row(1),
    { path: row(4).path, title: '不适用', reason: '平台不匹配' },
  ]
  const id = await q.start('工单', 'batch', rows)
  await flush()
  assert.equal(await q.start('重复', 'batch', rows), id)
  assert.equal(jobs.get(id)!.rows.length, 4)
  assert.ok(!JSON.stringify(jobs.get(id)).includes('secret'))
  await q.control(id, 'pause')
  off()
  const run = jobs.get(id)!.rows[0].run!
  receipts.set(run.id, {
    runId: run.id,
    steps: [{ status: 'FAIL', actual: '显示错误' }],
  })
  const restored = new TaskQueue({ ...session, sessionId: 's2' })
  t.after(restored.connect())
  await flush()
  assert.equal(reports.size, 1)
  assert.equal(jobs.get(id)!.rows[0].status, 'failed')
  assert.equal(jobs.get(id)!.state, 'paused')
  assert.deepEqual(sent, [row(1).path])
  await restored.control(id, 'resume')
  await flush()
  assert.deepEqual(sent, [row(1).path, row(2).path])
  await restored.control(id, 'stop')
  const second = jobs.get(id)!.rows[1].run!
  assert.deepEqual(cancelled, [second.id])
  receipts.set(second.id, {
    runId: second.id,
    steps: [{ status: 'FAIL', actual: '失败' }],
  })
  await restored.reload()
  await restored.control(id, 'resume')
  await flush()
  assert.equal(jobs.get(id)!.state, 'stopped')
  assert.equal(sent.length, 2)
  assert.equal(reports.size, 2)
})

test('resume never resubmits in-flight work and recovers a saved report before dispatching next row', async (t) => {
  const { session, reports, jobs, sent } = fixture()
  const q = new TaskQueue(session)
  const off = q.connect()
  t.after(off)
  await flush()
  const id = await q.start('工单', 'batch', [row(1), row(2)])
  await flush()
  off()
  const run = jobs.get(id)!.rows[0].run!
  const next = new TaskQueue(session)
  t.after(next.connect())
  await flush()
  assert.deepEqual(next.snapshot().scheduled, [])
  await next.control(id, 'resume')
  await flush()
  assert.equal(sent.length, 1)
  reports.set(run.id, {
    ...run,
    batch: id,
    total: 2,
    path: row(1).path,
    title: row(1).title,
    environment: 'pre',
    platform: 'pc',
    actions: ['打开页面'],
    expected: ['显示内容'],
    status: 'passed',
    text: 'ok',
    available: [1],
  })
  await next.reload()
  await flush()
  assert.equal(jobs.get(id)!.rows[0].status, 'passed')
  assert.deepEqual(sent, [row(1).path, row(2).path])
})

test('single and batch share one queue, changed inputs pause without submission', async (t) => {
  const { session, sent, jobs, receipts } = fixture()
  const queue = new TaskQueue(session)
  t.after(queue.connect())
  await flush()
  const id = await queue.start('单条', 'single', [row(1)])
  const next = await queue.start('批量', 'batch', [row(2), row(3)])
  await flush()
  assert.equal(sent.length, 1)
  const run = jobs.get(id)!.rows[0].run!
  receipts.set(run.id, {
    runId: run.id,
    steps: [{ status: 'PASS', actual: '可见' }],
  })
  session.send = async () => {
    throw new Error('版本变化')
  }
  await queue.reload()
  await flush()
  assert.equal(jobs.get(id)!.state, 'finished')
  assert.equal(jobs.get(id)!.rows[0].status, 'unknown')
  assert.equal(jobs.get(next)!.state, 'paused')
  assert.match(jobs.get(next)!.note, /版本变化/)
  assert.equal(jobs.get(next)!.rows[0].run, undefined)
})

test('host rejects stale checkpoints and accepts a matching result after panel disconnect only once', async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), 'task-test-'))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  const job = planJob('工单', 'single', [row(1)])
  const run = {
    id: crypto.randomUUID(),
    requestId: 'req',
    sessionId: 'session',
    started: Date.now(),
  }
  job.rows[0].run = run
  await saveJob(cwd, job)
  await assert.rejects(saveJob(cwd, job), /其他窗口/)
  const text = acceptancePrompt(run.id, {
    ...row(1).task,
    batch: { id: job.id, total: 1 },
  })
  const exec = {
    agent: {
      session: {
        header: { cwd },
        readEvents: async () => [
          {
            type: 'user/message',
            data: {
              source: { kind: 'user' },
              content: [{ type: 'text', text }],
            },
          },
        ],
      },
    },
  }
  const receipt = {
    runId: run.id,
    steps: [{ status: 'PASS', actual: '已显示' }],
  }
  await resultTool.execute(receipt, exec)
  await resultTool.execute(receipt, exec)
  await assert.rejects(
    resultTool.execute(
      { ...receipt, steps: [{ status: 'FAIL', actual: '不同结果' }] },
      exec,
    ),
    /不同的回执/,
  )
  assert.deepEqual(
    JSON.parse(
      await readFile(
        join(cwd, '.caserelay', 'receipts', run.id + '.json'),
        'utf8',
      ),
    ),
    receipt,
  )
  assert.throws(() =>
    planJob('工单', 'single', [{ ...row(1), path: '../CASE-0001.md' }]),
  )
})

test('never cancel an unrelated turn or a queued request', async () => {
  const run = {
    id: crypto.randomUUID(),
    requestId: 'rpc',
    sessionId: 's1',
    started: Date.now(),
  }
  let calls = 0
  const event = {
    type: 'user/message',
    data: {
      source: { kind: 'user', rpcId: 'another' },
      content: [{ type: 'text', text: acceptancePrompt(run.id, row(1).task) }],
    },
  }
  const binding = {
    eventSource: { getSnapshot: () => ({ entries: [{ event }] }) },
    session: {
      cancel: async () => {
        calls++
        return { ok: true }
      },
    },
  }
  const store = createSessionStore({
    sessions: {
      list: {
        getSnapshot: () => ({
          byId: { s1: { id: 's1', retainedBy: { mainView: 1 } } },
        }),
      },
      binding: () => binding,
    },
    remote: {},
  } as unknown as ClientContext)
  const session = store.check('s1')!
  assert.equal(await session.cancelRun(run), false)
  event.data.source.rpcId = 'rpc'
  assert.equal(await session.cancelRun(run), true)
  event.type = 'turn/end'
  assert.equal(await session.cancelRun(run), false)
  assert.equal(calls, 1)
})

test('recheck delayed evidence only updates the original report and never submits again', async (t) => {
  const { session, jobs, receipts, reports, sent } = fixture()
  const queue = new TaskQueue(session)
  t.after(queue.connect())
  await flush()
  const id = await queue.start('单条', 'single', [row(1)])
  await flush()
  const run = jobs.get(id)!.rows[0].run!
  receipts.set(run.id, {
    runId: run.id,
    steps: [{ status: 'PASS', actual: '已显示' }],
  })
  await queue.reload()
  await flush()
  assert.equal(jobs.get(id)!.rows[0].status, 'unknown')
  const original = Object.getOwnPropertyDescriptor(globalThis, 'Image')
  Object.defineProperty(globalThis, 'Image', {
    configurable: true,
    value: class {
      async decode() {}
    },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'Image', original)
    else Reflect.deleteProperty(globalThis, 'Image')
  })
  session.screenshot = async () => new Blob(['test'])
  await queue.recheck(id, run.id)
  assert.equal(jobs.get(id)!.rows[0].status, 'passed')
  assert.deepEqual(reports.get(run.id)?.available, [1])
  assert.equal(jobs.get(id)!.state, 'finished')
  assert.equal(reports.size, 1)
  assert.equal(sent.length, 1)
})

test('unconfirmed submission stays pending across reconnect without resending', async (t) => {
  const { session, jobs, sent } = fixture()
  const send = session.send
  session.send = async (...args) => {
    await send(...args)
    throw new Error('连接中断')
  }
  const q = new TaskQueue(session)
  const off = q.connect()
  t.after(off)
  await flush()
  const id = await q.start('工单', 'batch', [row(1), row(2)])
  await flush()
  assert.equal(jobs.get(id)!.state, 'paused')
  assert.ok(jobs.get(id)!.rows[0].run)
  off()
  const q2 = new TaskQueue(session)
  t.after(q2.connect())
  await flush()
  await q2.control(id, 'resume')
  await flush()
  assert.equal(sent.length, 1)
})
