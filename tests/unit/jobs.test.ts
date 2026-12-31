import { renderNotice } from '@/shared/messages'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setImmediate as flush } from 'node:timers/promises'
import { planJob, TaskQueue } from '@/client/tasks/queue'
import { startPlans } from '@/client/utils/batch'
import { TaskActivity } from '@/client/tasks/activity'
import type { EventEntry } from '@/types/dsh/events'
import { acceptancePrompt } from '@/client/dsh/acceptance'
import { createSessionStore } from '@/client/dsh/session'
import { saveJob } from '@/host/jobs'
import { resultTool } from '@/host/resultTool'
import {
  awaitingStop,
  jobPending,
  jobStartedAt,
  parseJob,
  removableJobs,
} from '@/shared/jobs'
import {
  acceptanceOverview,
  acceptanceResult,
  canRetest,
  indexRetests,
  retestPlan,
} from '@/shared/retests'
import { parseReport } from '@/shared/reports'
import { paginateReports } from '@/client/utils/reportPagination'
import { paginateTasks } from '@/client/utils/taskPagination'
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
  const prompts: string[] = []
  const cancelled: string[] = []
  const session = {
    dependencies: { requireReady: async () => {} },
    sessionId: 's1',
    events: { getSnapshot: () => ({ entries: [] }), subscribe: () => () => {} },
    jobs: {
      load: async () => ({ jobs: [...jobs.values()], errors: [] }),
      save: async (job: Job) => {
        assert.equal(job.revision, (jobs.get(job.id)?.revision || 0) + 1)
        jobs.set(job.id, structuredClone(parseJob(job)))
      },
      remove: async (target: Job | Job[]) => {
        for (const job of Array.isArray(target) ? target : [target]) {
          assert.equal(jobs.get(job.id)?.revision, job.revision)
          jobs.delete(job.id)
        }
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
      prompts.push(text)
      sent.push(task.path)
      return rpc
    },
    async cancelRun(run: { id: string }) {
      cancelled.push(run.id)
      return 'requested'
    },
  } as unknown as CheckSession
  return { session, jobs, receipts, reports, sent, prompts, cancelled }
}

test('前置条件阻塞时只读取现场文件，即使没有截图也保留阻塞原因', async (t) => {
  const { session, jobs, receipts, reports, prompts } = fixture()
  const seen: (number | undefined)[] = []
  session.screenshot = async (_, step) => {
    seen.push(step)
    throw new Error('无截图')
  }
  const queue = new TaskQueue(session)
  t.after(queue.connect())
  await flush()
  const item = row(1)
  const task = {
    ...item.task,
    count: 3,
    actions: ['新增', '删除', '再新增'],
    expected: ['1', '0', '1'],
  }
  const id = await queue.start('前置阻塞', 'single', [{ ...item, task }])
  await flush()
  const run = jobs.get(id)!.rows[0].run!
  assert.match(prompts[0], /新 Space 可能共享/)
  assert.match(prompts[0], /preconditionBlocked/)
  assert.match(prompts[0], /cleanupIssue/)
  const reason = '已有记录，无法安全隔离'
  receipts.set(run.id, {
    runId: run.id,
    steps: [],
    preconditionBlocked: reason,
  })
  await queue.reload()
  await flush()
  assert.deepEqual(seen, [1])
  assert.equal(jobs.get(id)!.rows[0].status, 'blocked')
  assert.equal(reports.get(run.id)?.preconditionBlocked, reason)
  assert.deepEqual(reports.get(run.id)?.available, [])
})

test('模型传输失败时优先读取回执，无回执才记执行异常并暂停后续用例', async (t) => {
  const { session, jobs, receipts, sent, reports } = fixture()
  const queue = new TaskQueue(session)
  t.after(queue.connect())
  await flush()
  const id = await queue.start('通信异常', 'batch', [row(1), row(2), row(3)])
  await flush()
  async function disconnect(index: number, submitted: boolean) {
    const run = jobs.get(id)!.rows[index].run!
    if (submitted)
      receipts.set(run.id, {
        runId: run.id,
        steps: [{ status: 'FAIL', actual: '列表未更新' }],
      })
    const error = {
      code: 'TRANSPORT',
      message: 'DeepSeek Messages transport failed',
    }
    session.events.getSnapshot = () => ({
      entries: [
        {
          event: {
            type: 'user/message',
            data: { source: { kind: 'user', rpcId: run.requestId } },
          },
        },
        {
          event: {
            type: 'turn/end',
            data: { reason: { kind: 'error', error } },
          },
        },
      ],
    })
    await queue.reload()
    await flush()
    return reports.get(run.id)!
  }
  const failed = await disconnect(0, true)
  assert.equal(failed.status, 'failed')
  const error = await disconnect(1, false)
  assert.equal(error.status, 'error')
  assert.match(error.text, /模型通信失败.*DeepSeek Messages transport failed/)
  assert.match(renderNotice(jobs.get(id)!.note), /执行异常.*下一条用例/)
  assert.equal(jobs.get(id)!.state, 'paused')
  assert.deepEqual(sent, [row(1).path, row(2).path])
  const index = indexRetests([...jobs.values()], queue.snapshot().reports)
  assert.deepEqual(acceptanceResult(jobs.get(id)!, index), {
    label: '未通过',
    tone: 'danger',
    summary: '通过 0 · 失败 1 · 执行异常 1 · 未执行 1',
  })
  assert.deepEqual(
    retestPlan(index, [error.id]).rows.map((r) => r.path),
    [row(2).path],
  )
})

test('失败后清理未完成保留失败结论并暂停后续派发', async (t) => {
  const { session, jobs, receipts, reports, sent } = fixture()
  const queue = new TaskQueue(session)
  t.after(queue.connect())
  await flush()
  const id = await queue.start('清理异常', 'batch', [row(1), row(2)])
  await flush()
  const run = jobs.get(id)!.rows[0].run!
  const cleanupIssue = '测试数据未能删除'
  receipts.set(run.id, {
    runId: run.id,
    steps: [{ status: 'FAIL', actual: '数量错误' }],
    cleanupIssue,
  })
  await queue.reload()
  await flush()
  assert.equal(reports.get(run.id)?.status, 'failed')
  assert.equal(reports.get(run.id)?.cleanupIssue, cleanupIssue)
  assert.equal(jobs.get(id)!.state, 'paused')
  assert.deepEqual(sent, [row(1).path])
})

test('追加提示词留空时保留原文，恢复任务后仅追加一次并保留换行', async (t) => {
  const { session, jobs, prompts } = fixture()
  const item = row(1)
  const base = acceptancePrompt('demo', item.task)
  assert.equal(
    acceptancePrompt('demo', { ...item.task, extraPrompt: ' \n ' }),
    base,
  )

  const extraPrompt = '重点检查列表顺序。\n核对完成状态。'
  const job = planJob(item.title, 'single', [
    { ...item, task: { ...item.task, extraPrompt } },
  ])
  const saved = JSON.parse(JSON.stringify(job))
  jobs.set(job.id, parseJob(saved))
  const queue = new TaskQueue(session)
  t.after(queue.connect())
  await flush()
  assert.equal(prompts.length, 0)
  await queue.control(job.id, 'resume')
  await flush()
  const run = jobs.get(job.id)!.rows[0].run!
  const original = acceptancePrompt(run.id, {
    ...item.task,
    batch: { id: job.id, total: 1 },
  })
  assert.equal(prompts.length, 1)
  assert.ok(prompts[0].startsWith(original))
  assert.ok(prompts[0].endsWith(extraPrompt))
  assert.equal(
    prompts[0].indexOf(extraPrompt),
    prompts[0].lastIndexOf(extraPrompt),
  )
  assert.ok(!prompts[0].includes('private=secret'))
})

test('恢复混合批次后只发送当前用例分组的规则，共用提示词单独追加', async (t) => {
  const { session, jobs, receipts, prompts } = fixture()
  const a = row(1)
  const b = row(2)
  const path = 'regression/tasks/edit/CASE-0002.md'
  const first = { title: '需求换算', body: '按下单汇率换算。' }
  const second = { title: '编辑规则', body: '只更新标题。' }
  const queue = new TaskQueue(session)
  const disconnect = queue.connect()
  t.after(disconnect)
  await flush()
  const id = await queue.start(
    '跨组',
    'batch',
    [
      { ...a, task: { ...a.task, rules: { 'money/RULE-0001': first } } },
      {
        ...b,
        path,
        task: { ...b.task, path, rules: { 'edit/RULE-0001': second } },
      },
    ],
    '统一检查',
  )
  await flush()
  const job = jobs.get(id)!
  assert.deepEqual(job.rules, {
    'money/RULE-0001': first,
    'edit/RULE-0001': second,
  })
  assert.ok(job.rows.every((r) => !r.task?.rules))
  assert.throws(() => parseJob({ ...job, rules: { 'jira/TEST-2': first } }))
  assert.match(prompts[0], /按下单汇率换算/)
  assert.doesNotMatch(prompts[0], /只更新标题/)
  await queue.control(id, 'pause')
  disconnect()
  const runId = job.rows[0].run!.id
  receipts.set(runId, {
    runId,
    steps: [{ status: 'FAIL', actual: '金额不符' }],
  })
  const restored = new TaskQueue({ ...session, sessionId: 's2' })
  t.after(restored.connect())
  await flush()
  await restored.control(id, 'resume')
  await flush()
  assert.equal(prompts.length, 2)
  assert.match(prompts[1], /只更新标题/)
  assert.doesNotMatch(prompts[1], /按下单汇率换算/)
  assert.ok(prompts.every((text) => text.endsWith('统一检查')))
})

test('同一用例双端执行按顺序派发，分别去重、保存报告和复测', async (t) => {
  const { session, jobs, receipts, reports, sent, prompts } = fixture()
  const queue = new TaskQueue(session)
  t.after(queue.connect())
  await flush()
  const desktop = row(1)
  const mobile = { ...desktop, task: { ...desktop.task, platform: 'mb' } }
  const start = () =>
    startPlans(queue, '双端', 'single', [[desktop], [mobile]], '检查标题')
  const ids = await start()
  assert.deepEqual(await start(), ids)
  await flush()
  assert.equal(jobs.size, 2)
  assert.deepEqual(sent, [desktop.path])
  assert.deepEqual(queue.snapshot().scheduled, ids)
  for (const [i, id] of ids.entries()) {
    const job = jobs.get(id)!
    const run = job.rows[0].run!
    const platform = i === 0 ? 'pc' : 'mb'
    assert.equal(job.rows[0].task!.platform, platform)
    assert.ok(prompts[i].includes('平台 ' + platform))
    assert.ok(prompts[i].endsWith('检查标题'))
    receipts.set(run.id, {
      runId: run.id,
      steps: [{ status: 'FAIL', actual: '标题不符' }],
    })
    await queue.reload()
    await flush()
    const report = reports.get(run.id)!
    assert.equal(report.platform, platform)
    assert.equal(report.batch, id)
    assert.equal(report.environment, 'pre')
  }
  assert.deepEqual(sent, [desktop.path, mobile.path])
  assert.equal(reports.size, 2)
  const index = indexRetests([...jobs.values()], Object.fromEntries(reports))
  const [pc, mb] = [...reports.keys()]
  assert.equal(retestPlan(index, [mb]).rows[0].task?.platform, 'mb')
  assert.throws(() => retestPlan(index, [pc, mb]), /同一原批次/)
})

test('第二个平台保存失败时保留已保存的任务并提示用户', async (t) => {
  const { session, jobs, sent } = fixture()
  const queue = new TaskQueue(session)
  t.after(queue.connect())
  await flush()
  const save = session.jobs.save
  session.jobs.save = async (job) => {
    if (job.rows[0].task?.platform === 'mb') throw new Error('保存失败')
    return save(job)
  }
  const pc = row(1)
  const mb = { ...pc, task: { ...pc.task, platform: 'mb' } }
  await assert.rejects(
    startPlans(queue, '整组', 'batch', [[pc], [mb]]),
    /电脑端任务已创建.*移动端任务创建失败.*保存失败/,
  )
  await flush()
  assert.equal(jobs.size, 1)
  assert.equal([...jobs.values()][0].rows[0].task?.platform, 'pc')
  assert.deepEqual(sent, [pc.path])
})

test('批量提示词只保存一份，跳过不适用用例，恢复后继续逐条追加', async (t) => {
  const { session, jobs, receipts, prompts, sent } = fixture()
  const rows = [
    row(1),
    { title: '跳过', path: row(2).path, reason: '平台不匹配' },
    row(3),
  ]
  const extra = '核对页面标题。\n重点检查列表顺序。'
  const queue = new TaskQueue(session)
  const disconnect = queue.connect()
  t.after(disconnect)
  await flush()
  const id = await queue.start('整单', 'batch', rows, '  ' + extra + '  ')
  await flush()
  const job = jobs.get(id)!
  assert.equal(job.extraPrompt, extra)
  assert.ok(job.rows.every((r) => !r.task?.extraPrompt))
  assert.throws(() => parseJob({ ...job, extraPrompt: 42 }))
  await queue.control(id, 'pause')
  disconnect()
  const run = job.rows[0].run!
  receipts.set(run.id, {
    runId: run.id,
    steps: [{ status: 'FAIL', actual: '显示错误' }],
  })
  const restored = new TaskQueue({ ...session, sessionId: 's2' })
  t.after(restored.connect())
  await flush()
  await restored.control(id, 'resume')
  await flush()
  assert.deepEqual(sent, [row(1).path, row(3).path])
  assert.equal(prompts.length, 2)
  for (const text of prompts) {
    assert.ok(text.endsWith(extra))
    assert.equal(text.split(extra).length, 2)
  }
})

test('相同执行范围按追加提示词区分任务，空白内容不影响去重', async (t) => {
  const { session, jobs } = fixture()
  const queue = new TaskQueue(session)
  t.after(queue.connect())
  await flush()
  const start = (prompt?: string) =>
    queue.start('选中用例', 'batch', [row(1), row(2)], prompt)
  const first = await start('检查标题')
  assert.equal(await start('  检查标题\n'), first)
  const second = await start('核对顺序')
  assert.notEqual(second, first)
  const blank = await start(' \n ')
  assert.equal(await start(), blank)
  assert.equal(jobs.get(blank)!.extraPrompt, undefined)
  assert.equal(jobs.size, 3)
})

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
  assert.match(renderNotice(jobs.get(next)!.note), /版本变化/)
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

test('DSH 上下文注入不影响正在执行的用例中断，排队用例只按消息编号撤回', async () => {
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
  const entries = [{ event }]
  const removed: string[] = []
  const queued = {
    id: 'queue-id',
    placement: 'queued',
    rpcId: 'rpc',
    content: event.data.content,
  }
  let queue: (typeof queued)[] = []
  let onRead = () => {}
  const binding = {
    eventSource: { getSnapshot: () => ({ entries }) },
    session: {
      sessionId: 's1',
      cancel: async () => {
        calls++
        return { ok: true }
      },
      updateQueue: async (id: string, action: unknown) => {
        assert.deepEqual(action, { kind: 'remove' })
        removed.push(id)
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
    remote: {
      session: {
        state: async () => {
          onRead()
          return { ok: true, value: { queue } }
        },
      },
    },
  } as unknown as ClientContext)
  const session = store.check('s1')!
  assert.equal(await session.cancelRun(run), 'unconfirmed')
  event.data.source.rpcId = 'rpc'
  entries.push({
    event: {
      type: 'user/message',
      data: { source: { kind: 'time-context', rpcId: '' }, content: [] },
    },
  })
  assert.equal(await session.cancelRun(run), 'requested')
  assert.equal(
    await session.cancelRun({ ...run, id: crypto.randomUUID() }),
    'unconfirmed',
  )
  assert.equal(
    await session.cancelRun({ ...run, sessionId: 's2' }),
    'unconfirmed',
  )
  const other = {
    event: {
      type: 'user/message',
      data: { source: { kind: 'user', rpcId: 'other' }, content: [] },
    },
  }
  entries.push(other)
  assert.equal(await session.cancelRun(run), 'unconfirmed')
  queue = [
    { ...queued, id: 'wrong-rpc', rpcId: 'other' },
    { ...queued, id: 'wrong-run', content: [{ type: 'text', text: 'other' }] },
    { ...queued, id: 'context', placement: 'context' },
  ]
  assert.equal(await session.cancelRun(run), 'unconfirmed')
  queue.push(queued)
  assert.equal(await session.cancelRun(run), 'removed')
  assert.deepEqual(removed, ['queue-id'])
  entries.pop()
  queue = []
  event.type = 'turn/end'
  assert.equal(await session.cancelRun(run), 'unconfirmed')
  assert.equal(calls, 1)
  // 在查询队列期间，该请求已进入当前轮次。
  onRead = () => {
    event.type = 'user/message'
  }
  assert.equal(await session.cancelRun(run), 'requested')
  assert.equal(calls, 2)
})

test('停止派发后仍能重试终止，收到中断事件才确认，剩余用例不派发', async (t) => {
  const { session, jobs, reports, sent } = fixture()
  const q = new TaskQueue(session)
  t.after(q.connect())
  await flush()
  const id = await q.start('工单', 'batch', [row(1), row(2)])
  await flush()
  const run = jobs.get(id)!.rows[0].run!
  session.cancelRun = async () => {
    throw new Error('会话暂时断开')
  }
  await q.control(id, 'stop')
  await flush()
  assert.equal(awaitingStop(jobs.get(id)!), true)
  assert.match(renderNotice(jobs.get(id)!.note), /重试终止/)
  assert.deepEqual(q.snapshot().scheduled, [])
  await q.control(id, 'resume')
  assert.equal(jobs.get(id)!.state, 'stopped')
  session.cancelRun = async () => 'requested'
  await q.control(id, 'stop')
  await flush()
  assert.match(renderNotice(jobs.get(id)!.note), /等待 DSH 确认/)
  assert.equal(reports.size, 0)
  session.events.getSnapshot = () => ({
    entries: [
      {
        event: {
          type: 'user/message',
          data: { source: { kind: 'user', rpcId: run.requestId } },
        },
      },
      {
        event: {
          type: 'user/message',
          data: { source: { kind: 'time-context' } },
        },
      },
      { event: { type: 'turn/end', data: { reason: { kind: 'aborted' } } } },
    ],
  })
  await q.reload()
  await flush()
  assert.equal(reports.get(run.id)?.status, 'cancelled')
  assert.equal(jobs.get(id)!.state, 'stopped')
  assert.equal(jobPending(jobs.get(id)!), false)
  assert.equal(jobs.get(id)!.note, '')
  assert.deepEqual(sent, [row(1).path])
})

test('撤回 DSH 排队消息后直接结束，保留未执行状态，不生成虚假报告', async (t) => {
  const { session, jobs, reports, sent } = fixture()
  session.cancelRun = async () => 'removed'
  const q = new TaskQueue(session)
  t.after(q.connect())
  await flush()
  const id = await q.start('排队工单', 'batch', [row(1), row(2)])
  await flush()
  await q.control(id, 'stop')
  await q.reload()
  await flush()
  const stopped = jobs.get(id)!
  assert.equal(stopped.state, 'stopped')
  assert.equal(jobPending(stopped), false)
  assert.ok(stopped.rows.every((item) => !item.status && !item.run))
  assert.equal(jobStartedAt(stopped), undefined)
  assert.match(renderNotice(stopped.note), /撤回/)
  assert.deepEqual(sent, [row(1).path])
  assert.equal(reports.size, 0)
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
test('异常批量复测沿用原规则、平台和环境，重启后按每条用例的最新关联报告更新整单', async (t) => {
  const { session, jobs, reports, receipts, sent, prompts } = fixture()
  const verified: string[] = []
  session.verifyTarget = async (task) => {
    verified.push(task.path)
  }
  const originalImage = Object.getOwnPropertyDescriptor(globalThis, 'Image')
  Object.defineProperty(globalThis, 'Image', {
    configurable: true,
    value: class {
      async decode() {}
    },
  })
  t.after(() => {
    if (originalImage) Object.defineProperty(globalThis, 'Image', originalImage)
    else Reflect.deleteProperty(globalThis, 'Image')
  })
  session.screenshot = async () => new Blob(['image'])
  let queue = new TaskQueue(session)
  const disconnect = queue.connect()
  t.after(disconnect)
  await flush()
  const rule = { title: '汇率', body: '按成交日汇率换算' }
  const items = [1, 2, 3].map((i) => {
    const item = row(i)
    return {
      ...item,
      task: {
        ...item.task,
        rules: { 'pricing/RULE-0001': rule },
        platform: 'mb',
      },
    }
  })
  const id = await queue.start('TEST-1', 'batch', items, '首轮说明')
  await flush()
  async function finish(batch: string, n: number, status: string) {
    const runId = jobs.get(batch)!.rows[n].run!.id
    receipts.set(runId, { runId, steps: [{ status, actual: '实际观察' }] })
    await queue.reload()
    await flush()
    return parseReport(JSON.parse(JSON.stringify(reports.get(runId))))
  }
  function index() {
    const { jobs, reports } = queue.snapshot()
    return indexRetests([...jobs].reverse(), reports)
  }
  const result = () => acceptanceResult(jobs.get(id)!, index())
  const exceptions = () =>
    paginateReports(
      [...reports.values()],
      { query: '', exceptions: true, size: 10, requested: 1 },
      index(),
    )
  const first = await finish(id, 0, 'FAIL')
  const pass = await finish(id, 1, 'PASS')
  const blocked = await finish(id, 2, 'BLOCKED')
  assert.equal(result().summary, '通过 1 · 失败 1 · 阻塞 1')
  assert.throws(() => retestPlan(index(), [pass.id]))
  const original = structuredClone(jobs.get(id))
  const again = await queue.retest([blocked.id, first.id, first.id], '重新核对')
  await flush()
  assert.deepEqual(verified, [first.path, blocked.path])
  assert.deepEqual(jobs.get(again)!.rules, jobs.get(id)!.rules)
  assert.ok(prompts.at(-1)!.includes('重新核对'))
  assert.ok(prompts.at(-1)!.includes(rule.body))
  assert.ok(!prompts.at(-1)!.includes('首轮说明'))
  assert.equal(canRetest(first, index().byReport.get(first.id)), false)
  await assert.rejects(queue.retest([first.id]), /正在复测/)
  assert.deepEqual(queue.snapshot().scheduled, [again])
  const retried = await finish(again, 0, 'PASS')
  assert.notEqual(retried.id, first.id)
  assert.deepEqual(retried.retest, {
    batch: id,
    original: first.id,
    previous: first.id,
  })
  assert.equal(retried.platform, 'mb')
  assert.equal(retried.environment, 'pre')
  assert.equal(result().summary, '通过 2 · 阻塞 1')
  assert.equal(result().label, '阻塞')
  disconnect()
  queue = new TaskQueue(session)
  t.after(queue.connect())
  await flush()
  const failed = await finish(again, 1, 'FAIL')
  assert.equal(result().summary, '通过 2 · 失败 1')
  assert.equal(exceptions().total, 1)
  assert.deepEqual(exceptions().rows[0].visible, [failed])
  assert.equal(exceptions().rows[0].rows.length, 3)
  assert.throws(() => retestPlan(index(), [blocked.id]))
  const last = await queue.retest([failed.id])
  await flush()
  const final = await finish(last, 0, 'PASS')
  assert.deepEqual(final.retest, {
    batch: id,
    original: blocked.id,
    previous: failed.id,
  })
  assert.deepEqual(
    index()
      .byReport.get(blocked.id)!
      .attempts.map((r) => r.id),
    [blocked.id, failed.id, final.id],
  )
  assert.equal(index().byReport.get(final.id)!.original.id, blocked.id)
  assert.deepEqual(result(), {
    label: '通过',
    tone: 'success',
    summary: '通过 3',
  })
  assert.equal(exceptions().total, 0)
  assert.equal(
    paginateReports(
      [...reports.values()],
      { query: '', exceptions: false, size: 10, requested: 1 },
      index(),
    ).total,
    3,
  )
  assert.deepEqual(jobs.get(id), original)
  assert.deepEqual(reports.get(first.id), first)
  assert.deepEqual(reports.get(blocked.id), blocked)
  assert.deepEqual(sent, [
    first.path,
    pass.path,
    blocked.path,
    first.path,
    blocked.path,
    blocked.path,
  ])
})

function record(job: Job, n: number, status: Report['status']) {
  const item = job.rows[n]
  const task = item.task!
  const id = crypto.randomUUID()
  const started = Date.now()
  item.run = { id, started, requestId: 'request', sessionId: 's1' }
  item.status = status
  return parseReport({
    id,
    started,
    batch: job.id,
    total: job.rows.filter((r) => r.task).length,
    path: item.path,
    title: item.title,
    environment: task.environment.name,
    platform: task.platform,
    actions: task.actions,
    expected: task.expected,
    text: '实际结果',
    available: [1],
    status,
    retest: item.retest,
  })
}

test('复测拒绝跨批次、已过期的选择，后续用例版本变化时整批都不派发', async (t) => {
  const { session, jobs, reports, sent } = fixture()
  const first = planJob('首轮', 'batch', [row(1), row(2)])
  const second = planJob('独立轮次', 'single', [row(1)])
  const a = record(first, 0, 'failed')
  const b = record(first, 1, 'blocked')
  const other = record(second, 0, 'failed')
  for (const report of [a, b, other]) reports.set(report.id, report)
  for (const job of [first, second])
    jobs.set(job.id, { ...job, state: 'finished' })
  session.verifyTarget = async (task) => {
    if (task.path === b.path) throw new Error('用例版本已变化')
  }
  const queue = new TaskQueue(session)
  t.after(queue.connect())
  await flush()
  await assert.rejects(queue.retest([]), /请选择失败、执行异常或阻塞/)
  await assert.rejects(queue.retest([a.id, other.id]), /同一原批次/)
  await assert.rejects(queue.retest([crypto.randomUUID()]), /已更新/)
  await assert.rejects(queue.retest([b.id, a.id]), /用例版本已变化/)
  assert.equal(jobs.size, 2)
  assert.deepEqual(sent, [])
  assert.deepEqual(queue.snapshot().scheduled, [])
})

test('报告卡片按原批次汇总最新结果，单条复测不缩小范围，跳过和未执行不计入通过数', () => {
  const source = planJob('整组执行', 'batch', [row(1), row(2)])
  const first = record(source, 0, 'passed')
  const error = record(source, 1, 'error')
  const reports = { [first.id]: first, [error.id]: error }
  const before = indexRetests([source], reports)
  const retry = planJob('复测', 'batch', retestPlan(before, [error.id]).rows)
  const passed = record(retry, 0, 'passed')
  const after = indexRetests([source, retry], {
    ...reports,
    [passed.id]: passed,
  })
  assert.equal(acceptanceOverview(source, before).passed, 1)
  assert.deepEqual(acceptanceOverview(source, after), {
    passed: 2,
    total: 2,
    result: { label: '通过', tone: 'success', summary: '通过 2' },
  })
  const partial = planJob('未完成', 'batch', [
    row(1),
    row(2),
    { path: row(3).path, title: '跳过项', reason: '不适用' },
  ])
  const only = record(partial, 0, 'passed')
  const index = indexRetests([partial], { [only.id]: only })
  const overview = acceptanceOverview(partial, index)
  assert.equal(overview.passed, 1)
  assert.equal(overview.total, 3)
  assert.equal(overview.result.summary, '通过 1 · 未执行 1 · 跳过 1')
})

test('重算只采纳同一计划、环境、平台、规则和版本，保留未执行和跳过项', () => {
  const original = planJob('计划', 'batch', [
    row(1),
    row(2),
    { path: row(3).path, title: '跳过项', reason: '不适用' },
  ])
  const failed = record(original, 0, 'failed')
  original.state = 'stopped'
  const independent = planJob('独立执行', 'single', [row(1)])
  const other = record(independent, 0, 'passed')
  const reports = { [failed.id]: failed, [other.id]: other }
  const base = indexRetests([original, independent], reports)
  const plan = retestPlan(base, [failed.id])
  const retry = planJob('复测', 'batch', plan.rows)
  function result(job: Job, report?: Report) {
    const all = { ...reports, ...(report && { [report.id]: report }) }
    return acceptanceResult(
      original,
      indexRetests([job, original, independent], all),
    )
  }
  const passed = record(retry, 0, 'passed')
  const before = acceptanceResult(original, base)
  assert.equal(before.summary, '通过 0 · 失败 1 · 未执行 1 · 跳过 1')
  assert.deepEqual(result(retry, passed), {
    label: '未完成',
    tone: 'neutral',
    summary: '通过 1 · 未执行 1 · 跳过 1',
  })
  for (const changes of [
    { version: 'case-v2' },
    { platform: 'mb' },
    { environment: { ...row(1).task.environment, version: 'env-v2' } },
    { environment: { ...row(1).task.environment, name: 'ft' } },
    { rules: { 'cash/RULE-0001': { title: '新规则', body: '汇率变更' } } },
  ]) {
    const different = planJob('复测', 'batch', [
      { ...plan.rows[0], task: { ...plan.rows[0].task!, ...changes } },
    ])
    assert.deepEqual(result(different, record(different, 0, 'passed')), before)
  }
  assert.deepEqual(result(retry, { ...passed, retest: undefined }), before)
  assert.deepEqual(
    result(retry, {
      ...passed,
      retest: { ...passed.retest!, original: other.id },
    }),
    before,
  )
  assert.deepEqual(result(retry, { ...passed, status: 'cancelled' }), before)
  assert.equal(result(retry, { ...passed, status: 'unknown' }).label, '待核实')
  assert.equal(
    acceptanceResult(original, indexRetests([original], {})).label,
    '待核实',
  )
  assert.throws(() =>
    parseReport({
      ...passed,
      retest: { ...passed.retest, previous: passed.id },
    }),
  )
  assert.throws(() =>
    parseJob({
      ...retry,
      rows: [
        { ...retry.rows[0], retest: { ...passed.retest, original: 'bad' } },
      ],
    }),
  )
})

test('待核实只重跑选中用例，保留原批次、报告和本轮执行要求', async (t) => {
  const { session, jobs, reports, receipts, sent, prompts } = fixture()
  const rule = { title: '订单', body: '按成交日汇率换算' }
  const item = row(2)
  const source = planJob(
    '整单',
    'batch',
    [
      row(1),
      {
        ...item,
        task: {
          ...item.task,
          platform: 'pc',
          rules: { 'money/RULE-0001': rule },
        },
      },
      row(3),
    ],
    '沿用本次说明',
  )
  const passed = record(source, 0, 'passed')
  const unknown = record(source, 1, 'unknown')
  source.state = 'paused'
  jobs.set(source.id, source)
  reports.set(passed.id, passed)
  reports.set(unknown.id, unknown)
  const before = structuredClone(source)
  const verified: string[] = []
  session.verifyTarget = async (task) => {
    verified.push(task.path)
  }
  const queue = new TaskQueue(session)
  t.after(queue.connect())
  await flush()
  const index = () =>
    indexRetests(queue.snapshot().jobs, queue.snapshot().reports)
  await assert.rejects(queue.rerun(source.id, passed.id))
  await assert.rejects(queue.rerun(crypto.randomUUID(), unknown.id))
  assert.throws(() => retestPlan(index(), [unknown.id]))
  const [run, duplicate] = await Promise.allSettled([
    queue.rerun(source.id, unknown.id),
    queue.rerun(source.id, unknown.id),
  ])
  assert.equal(run.status, 'fulfilled')
  assert.equal(duplicate.status, 'rejected')
  await flush()
  const retry = jobs.get(run.value)!
  assert.equal(retry.kind, 'single')
  assert.equal(retry.rows.length, 1)
  assert.deepEqual(retry.rows[0].task, source.rows[1].task)
  assert.deepEqual(verified, [item.path])
  assert.deepEqual(sent, [item.path])
  assert.ok(prompts[0].includes(rule.body))
  assert.ok(prompts[0].includes('沿用本次说明'))
  assert.equal(index().byReport.get(unknown.id)?.pending, retry.id)
  assert.deepEqual(queue.snapshot().scheduled, [retry.id])
  const runId = retry.rows[0].run!.id
  assert.notEqual(runId, unknown.id)
  receipts.set(runId, {
    runId,
    steps: [{ status: 'FAIL', actual: '没有显示' }],
  })
  await queue.reload()
  await flush()
  const latest = reports.get(runId)!
  assert.deepEqual(latest.retest, {
    batch: source.id,
    original: unknown.id,
    previous: unknown.id,
  })
  assert.equal(index().byReport.get(unknown.id)?.latest.id, runId)
  assert.equal(
    acceptanceResult(source, index()).summary,
    '通过 1 · 失败 1 · 未执行 1',
  )
  assert.equal(canRetest(latest, index().byReport.get(runId)), true)
  await assert.rejects(queue.rerun(source.id, unknown.id))
  receipts.set(unknown.id, {
    runId: unknown.id,
    steps: [{ status: 'BLOCKED', actual: '迟到的回执' }],
  })
  await queue.recheck(source.id, unknown.id)
  assert.deepEqual(jobs.get(source.id), before)
  assert.deepEqual(reports.get(unknown.id), unknown)
  assert.deepEqual(sent, [item.path])
  await queue.control(source.id, 'resume')
  await flush()
  assert.deepEqual(sent, [item.path, row(3).path])
})

test('任务时间取本轮最早的执行时间，忽略排队和跳过的用例', () => {
  const job = planJob('整组执行', 'batch', [
    { path: row(1).path, title: '跳过项', reason: '不适用' },
    row(2),
    row(3),
  ])
  assert.equal(jobStartedAt(job), undefined)
  const started = job.created + 60_000
  record(job, 1, 'passed')
  job.rows[1].run!.started = started
  job.state = 'paused'
  assert.equal(jobStartedAt(job), started)
  record(job, 2, 'passed')
  job.rows[2].run!.started = started + 1000
  job.state = 'finished'
  assert.equal(jobStartedAt(job), started)
  job.rows.reverse()
  assert.equal(jobStartedAt(job), started)
})

test('未结束任务置顶，历史按任务分页，返回按编号定位并处理末页删除', () => {
  const active = planJob('排队', 'single', [row(1)])
  const paused = planJob('暂停', 'single', [row(1)])
  paused.state = 'paused'
  const stopping = planJob('终止中', 'single', [row(1)])
  record(stopping, 0, 'passed')
  stopping.state = 'stopped'
  stopping.rows[0].status = undefined
  const history = Array.from({ length: 21 }, (_, i) => {
    const job = planJob(String(i), 'batch', [row(1), row(2)])
    job.state = 'stopped'
    return job
  })
  const jobs = [history[0], active, paused, ...history.slice(1), stopping]
  const second = paginateTasks(jobs, 2, 10)
  assert.deepEqual(second.pending, [active, paused, stopping])
  assert.deepEqual(removableJobs(jobs), history)
  assert.deepEqual(second.rows, history.slice(10, 20))
  assert.equal(second.total, 21)
  assert.equal(second.pages, 3)
  assert.equal(paginateTasks(jobs, 2, 10, active.id).page, 2)
  assert.equal(paginateTasks(jobs, 1, 20, history[20].id).page, 2)
  active.state = 'stopped'
  assert.equal(paginateTasks(jobs, 2, 10, history[19].id).page, 3)
  const remaining = jobs.filter((job) => job !== active && job !== history[20])
  const last = paginateTasks(remaining, 3, 10, history[20].id)
  assert.equal(last.page, 2)
  assert.equal(last.last, 20)
  assert.deepEqual(last.rows, history.slice(10, 20))
})

test('只删除选中的历史任务，拒绝过期版本及未结束的任务', async (t) => {
  const { session, jobs } = fixture()
  const stopped = planJob('终止', 'single', [row(1)])
  stopped.state = 'stopped'
  const paused = planJob('暂停', 'single', [row(2)])
  paused.state = 'paused'
  for (const job of [stopped, paused]) jobs.set(job.id, job)
  const queue = new TaskQueue(session)
  t.after(queue.connect())
  await flush()
  await assert.rejects(queue.remove(paused), /完成或终止/)
  await assert.rejects(queue.remove({ ...stopped, revision: 2 }), /任务已变化/)
  assert.equal(jobs.size, 2)
  await queue.remove(stopped)
  assert.deepEqual(queue.snapshot().jobs, [paused])
  await assert.rejects(queue.remove(stopped), /任务已变化/)
  await queue.reload()
  assert.deepEqual(queue.snapshot().jobs, [paused])
})

test('清空任务覆盖所有历史页，只提交确认时的任务，统一刷新一次报告', async (t) => {
  const { session, jobs } = fixture()
  const queue = new TaskQueue(session)
  const pending = planJob('未结束', 'single', [row(1)])
  pending.state = 'paused'
  jobs.set(pending.id, pending)
  for (let i = 0; i < 21; i++) {
    const job = planJob('历史任务 ' + i, 'single', [row(1)])
    job.state = 'stopped'
    jobs.set(job.id, job)
  }
  t.after(queue.connect())
  await flush()
  const confirmed = removableJobs(queue.snapshot().jobs)
  assert.equal(confirmed.length, 21)
  const recent = planJob('确认后才结束', 'single', [row(2)])
  recent.state = 'stopped'
  jobs.set(recent.id, recent)
  await queue.reload()
  const remove = t.mock.method(session.jobs, 'remove')
  const load = t.mock.method(session.reports, 'load')
  await queue.remove(confirmed)
  assert.equal(remove.mock.callCount(), 1)
  assert.equal(load.mock.callCount(), 1)
  assert.deepEqual(queue.snapshot().jobs, [pending, recent])
  assert.deepEqual([...jobs.values()], [pending, recent])
})

test('执行异常只重跑当前用例，避免重复派发和批量复测冲突，原批次保持暂停', async (t) => {
  const { session, jobs, reports, sent, prompts } = fixture()
  const source = planJob(
    '整组执行',
    'batch',
    [row(1), row(2), row(3)],
    '检查筛选',
  )
  const passed = record(source, 0, 'passed')
  const issue = record(source, 1, 'error')
  source.state = 'paused'
  jobs.set(source.id, source)
  reports.set(passed.id, passed)
  reports.set(issue.id, issue)
  const original = structuredClone(source)
  session.verifyTarget = async (task) => assert.equal(task.path, issue.path)
  const queue = new TaskQueue(session)
  t.after(queue.connect())
  await flush()
  const id = await queue.rerun(source.id, issue.id)
  await flush()
  const retry = jobs.get(id)!
  assert.equal(retry.kind, 'single')
  assert.equal(retry.rerunOf, source.id)
  assert.equal(retry.rows.length, 1)
  assert.deepEqual(retry.rows[0].task, source.rows[1].task)
  assert.deepEqual(sent, [issue.path])
  assert.ok(prompts[0].includes('检查筛选'))
  const index = () =>
    indexRetests(queue.snapshot().jobs, queue.snapshot().reports)
  assert.equal(index().byReport.get(issue.id)?.pending, id)
  await assert.rejects(queue.rerun(source.id, issue.id), /正在重新执行/)
  await assert.rejects(queue.retest([issue.id]), /正在复测/)
  const result = record(retry, 0, 'passed')
  retry.state = 'finished'
  reports.set(result.id, result)
  await queue.reload()
  await flush()
  assert.equal(index().byReport.get(issue.id)?.latest.id, result.id)
  assert.equal(acceptanceResult(source, index()).summary, '通过 2 · 未执行 1')
  await assert.rejects(queue.rerun(source.id, issue.id))
  assert.deepEqual(jobs.get(source.id), original)
  assert.deepEqual(sent, [issue.path])
})

test('重跑使用最近一轮复测的快照，拒绝过期版本和篡改，更新整单结论', async (t) => {
  const { session, jobs, reports, sent, prompts } = fixture()
  const source = planJob('整单', 'batch', [row(1)])
  const failed = record(source, 0, 'failed')
  source.state = 'finished'
  const plan = retestPlan(indexRetests([source], { [failed.id]: failed }), [
    failed.id,
  ])
  const rule = { title: '新规则', body: '按支付时间计算' }
  plan.rows[0].task!.rules = { 'pricing/RULE-0002': rule }
  const previous = planJob('复测', 'batch', plan.rows, '检查支付')
  previous.reuseRules = false
  const unknown = record(previous, 0, 'unknown')
  previous.state = 'finished'
  for (const job of [source, previous]) jobs.set(job.id, job)
  for (const report of [failed, unknown]) reports.set(report.id, report)
  const queue = new TaskQueue(session)
  t.after(queue.connect())
  await flush()
  session.verifyTarget = async () => {
    throw new Error('用例已变化')
  }
  await assert.rejects(queue.rerun(previous.id, unknown.id), /用例已变化/)
  assert.deepEqual(sent, [])
  assert.equal(jobs.size, 2)
  session.verifyTarget = async () => {}
  const id = await queue.rerun(previous.id, unknown.id)
  await flush()
  assert.deepEqual(sent, [unknown.path])
  assert.ok(prompts[0].includes(rule.body))
  assert.ok(prompts[0].includes('检查支付'))
  const retry = jobs.get(id)!
  assert.deepEqual(retry.rows[0].retest, {
    batch: source.id,
    original: failed.id,
    previous: unknown.id,
  })
  const cwd = await mkdtemp(join(tmpdir(), 'rerun-test-'))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  const dir = join(cwd, '.caserelay', 'tasks')
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, source.id + '.json'), JSON.stringify(source))
  await writeFile(join(dir, previous.id + '.json'), JSON.stringify(previous))
  const initial = {
    ...retry,
    revision: 1,
    rows: retry.rows.map((row) => ({ ...row, run: undefined })),
  }
  await assert.rejects(
    saveJob(cwd, { ...initial, extraPrompt: '其他说明' }),
    /不一致/,
  )
  await assert.rejects(
    saveJob(cwd, {
      ...initial,
      rules: { 'pricing/RULE-0002': { ...rule, body: '其他规则' } },
    }),
    /不一致/,
  )
  await saveJob(cwd, initial)
  await saveJob(cwd, retry)
  const final = record(retry, 0, 'passed')
  const history = indexRetests([retry, previous, source], {
    [final.id]: final,
    [failed.id]: failed,
    [unknown.id]: unknown,
  })
  assert.equal(acceptanceResult(source, history).label, '通过')
  assert.equal(history.byReport.get(final.id)?.attempts.length, 3)
})

test('任务菜单红点仅在队列执行时显示，跨任务保持，暂停、完成和终止后消失', async (t) => {
  const { session, jobs, receipts } = fixture()
  const dormant = planJob('待恢复', 'single', [row(3)])
  jobs.set(dormant.id, dormant)
  const queue = new TaskQueue(session)
  t.after(queue.connect())
  await flush()
  assert.equal(queue.hasRunningTask(), false)

  const first = await queue.start('单条', 'single', [row(1)])
  const next = await queue.start('批量', 'batch', [row(1), row(2)])
  await flush()
  assert.equal(queue.hasRunningTask(), true)
  const run = jobs.get(first)!.rows[0].run!
  receipts.set(run.id, {
    runId: run.id,
    steps: [],
    preconditionBlocked: '环境不可用',
  })
  await queue.reload()
  await flush()
  assert.equal(jobs.get(first)!.state, 'finished')
  assert.equal(queue.hasRunningTask(), true)
  await queue.control(next, 'pause')
  assert.equal(queue.hasRunningTask(), false)
  await queue.control(next, 'resume')
  assert.equal(queue.hasRunningTask(), true)
  await queue.control(next, 'stop')
  assert.equal(queue.hasRunningTask(), false)
})

test('侧栏跟随队列，切到聊天后只观察已派发的请求，结束时熄灭红点', async (t) => {
  const { session, jobs, sent } = fixture()
  const queue = new TaskQueue(session)
  const activity = new TaskActivity()
  const disconnect = queue.connect()
  t.after(disconnect)
  const detach = activity.track(queue, session.sessionId)
  await flush()
  assert.equal(activity.snapshot(), undefined)
  const id = await queue.start('整单', 'batch', [row(1), row(2)])
  await flush()
  assert.equal(activity.snapshot()?.sessionId, session.sessionId)
  await queue.control(id, 'pause')
  assert.equal(activity.snapshot(), undefined)
  await queue.control(id, 'resume')
  await flush()
  assert.equal(activity.snapshot()?.sessionId, session.sessionId)
  disconnect()
  detach()
  const run = activity.snapshot()!.run!
  assert.equal(run.id, jobs.get(id)!.rows[0].run!.id)
  const entries: EventEntry[] = [
    { event: { type: 'turn/end', data: { reason: { kind: 'completed' } } } },
    {
      event: {
        type: 'user/message',
        data: { source: { kind: 'user', rpcId: run.requestId } },
      },
    },
  ]
  const observers = new Set<() => void>()
  const off = activity.watch(run, {
    getSnapshot: () => ({ entries }),
    subscribe: (fn) => {
      observers.add(fn)
      return () => observers.delete(fn)
    },
  })
  t.after(off)
  assert.equal(activity.snapshot()?.run, run)
  entries.push({
    event: { type: 'turn/end', data: { reason: { kind: 'completed' } } },
  })
  observers.forEach((fn) => fn())
  assert.equal(activity.snapshot(), undefined)
  assert.equal(observers.size, 0)
  assert.deepEqual(sent, [row(1).path])
})

test('回到面板后仍在执行的请求保持红点，不自动恢复后续派发', async (t) => {
  const { session, jobs, sent } = fixture()
  const queue = new TaskQueue(session)
  const activity = new TaskActivity()
  const disconnect = queue.connect()
  const detach = activity.track(queue, session.sessionId)
  await flush()
  const id = await queue.start('批量', 'batch', [row(1), row(2)])
  await flush()
  const run = jobs.get(id)!.rows[0].run!
  disconnect()
  detach()
  const entries: EventEntry[] = [
    {
      event: {
        type: 'user/message',
        data: { source: { kind: 'user', rpcId: run.requestId } },
      },
    },
  ]
  session.events.getSnapshot = () => ({ entries })
  const restored = new TaskQueue(session)
  t.after(restored.connect())
  t.after(activity.track(restored, session.sessionId))
  assert.equal(activity.snapshot()?.run?.id, run.id)
  await flush()
  assert.equal(restored.hasRunningTask(), true)
  assert.equal(activity.snapshot()?.sessionId, session.sessionId)
  assert.deepEqual(restored.snapshot().scheduled, [])
  entries.push({
    event: { type: 'turn/end', data: { reason: { kind: 'aborted' } } },
  })
  await restored.reload()
  await flush()
  assert.equal(restored.hasRunningTask(), false)
  assert.equal(activity.snapshot(), undefined)
  assert.deepEqual(sent, [row(1).path])
})

test('缺少依赖不创建任务，派发前失去依赖则暂停，恢复后只发送一次', async (t) => {
  const { session, jobs, sent, reports } = fixture()
  const queue = new TaskQueue(session)
  t.after(queue.connect())
  await flush()
  let ready = false
  session.dependencies.requireReady = async (dispatch) => {
    if (!ready || dispatch) throw new Error('缺少依赖')
  }
  await assert.rejects(queue.start('单条', 'single', [row(1)]), /缺少依赖/)
  assert.equal(jobs.size, 0)
  ready = true
  const id = await queue.start('整单', 'batch', [row(1), row(2)])
  await flush()
  assert.equal(jobs.get(id)?.state, 'paused')
  assert.equal(jobs.get(id)?.rows[0].run, undefined)
  assert.equal(sent.length, 0)
  assert.equal(reports.size, 0)
  session.dependencies.requireReady = async () => {}
  await queue.control(id, 'resume')
  await flush()
  assert.deepEqual(sent, [row(1).path])
})
