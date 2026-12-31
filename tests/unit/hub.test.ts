import { renderNotice, dictionaryText } from '@/shared/messages'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  symlink,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { randomUUID } from 'node:crypto'
import { deleteReport } from '@/host/delete-report'
import { deleteCase, saveCase } from '@/host/cases'
import { projectCommand } from '@/host/project'
import { caseStore } from '@/client/dsh/cases'
import { saveJob } from '@/host/jobs'
import { removableJobs, rerunRow } from '@/shared/jobs'
import { saveReport } from '@/host/reports'
import { planJob } from '@/client/tasks/queue'
import { reportStore } from '@/client/dsh/reports'
import { jobStore } from '@/client/dsh/jobs'
import { readScreenshot } from '@/client/dsh/probe'
import { indexRetests, acceptanceResult, retestPlan } from '@/shared/retests'
import {
  readMarkdownReport,
  markdown,
  frontmatter,
} from '@/shared/markdown-report'
import { hubBatchId, reportFolder } from '@/shared/reports'
import type { ClientContext } from '@/types/dsh/client'
import type { JobRow, Job } from '@/types/jobs'
import type { Report } from '@/types/reports'

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
  'base64',
)
const rules = {
  'tasks/RULE-0001': { title: '编辑规则', body: '标题不能为空。' },
}
const env = {
  name: 'development',
  baseURL: 'https://example.org',
  origin: 'https://example.org',
  version: 'private-env-version',
}

function fixture(
  root: string,
  format: 'bytes' | 'blob' | 'arrayBuffer' = 'bytes',
) {
  const ctx = {
    sessions: { list: { getSnapshot: () => ({ byId: { s: { cwd: root } } }) } },
    remote: {
      commands: {
        execute: async (_: string, command: string) => ({
          ok: true,
          value: {
            result: await projectCommand({
              agent: { session: { header: { cwd: root } } },
              rawInput: command.slice('/caserelay '.length),
            }),
          },
        }),
      },
      workspaceFiles: {
        list: async (_: string, { path }: { path: string }) => {
          const list = await readdir(path, { withFileTypes: true }).catch(
            () => null,
          )
          return list
            ? {
                ok: true,
                value: {
                  path: relative(root, path).replaceAll('\\', '/'),
                  entries: list.map((e) => ({
                    name: e.name,
                    type: e.isDirectory() ? 'directory' : 'file',
                  })),
                },
              }
            : { ok: false, error: { code: 'workspace-file/not-found' } }
        },
        readBytes: async (_: string, { path }: { path: string }) => {
          const bytes = await readFile(path)
          const data =
            format === 'blob'
              ? new Blob([bytes])
              : format === 'arrayBuffer'
                ? Uint8Array.from(bytes).buffer
                : bytes
          return {
            ok: true,
            value: Object.freeze({ absolutePath: path, eof: true, data }),
          }
        },
      },
    },
  } as unknown as ClientContext
  return { ctx, store: reportStore(ctx, 's') }
}

async function setup(root: string, count = 2) {
  for (const dir of [
    'config/env',
    'docs/rules/tasks',
    'docs/cases/jira/CR-1234',
  ])
    await mkdir(join(root, dir), { recursive: true })
  await writeFile(join(root, 'config/env/default.json'), '{"site":"demo"}')
  await writeFile(
    join(root, 'config/env/development.json'),
    '{"baseURL":"https://example.org"}',
  )
  await writeFile(
    join(root, 'docs/rules/tasks/RULE-0001.md'),
    '---\ntitle: 编辑规则\n---\n标题不能为空。\n',
  )
  const rows: JobRow[] = []
  for (let n = 1; n <= count; n++) {
    const path = 'jira/CR-1234/CASE-000' + n + '.md'
    const title = '编辑标题 ' + n
    await writeFile(
      join(root, 'docs/cases', path),
      '---\ntitle: ' +
        title +
        '\nplatforms: [pc]\nrules: [tasks/RULE-0001]\n---\n\n## 操作步骤\n\n1. 点击\n\n## 预期结果\n\n1. 已选中\n',
    )
    rows.push({
      path,
      title,
      task: {
        path,
        title,
        environment: env,
        platform: 'pc',
        count: 1,
        actions: ['点击'],
        expected: ['已选中'],
        rules,
        version: 'local-only-version',
      },
    })
  }
  return rows
}

async function record(
  root: string,
  job: Job,
  i: number,
  status: 'blocked' | 'passed' | 'error',
) {
  const row = job.rows[i]
  const run = {
    id: randomUUID(),
    started: Date.now(),
    sessionId: 'local-only-session',
    requestId: 'local-only-request',
  }
  row.run = run
  job.revision++
  await saveJob(root, job)
  const evidence = join(root, '.caserelay/checks', run.id)
  await mkdir(evidence, { recursive: true })
  await writeFile(join(evidence, '1.png'), png)
  await saveReport(root, {
    id: run.id,
    batch: job.id,
    path: row.path,
    started: run.started,
    retest: row.retest,
    title: row.title,
    status,
    text:
      status === 'error'
        ? '模型通信失败'
        : status === 'passed'
          ? '1. PASS 已选中'
          : '',
    preconditionBlocked: status === 'blocked' ? '列表非空' : undefined,
    actions: ['点击'],
    expected: ['已选中'],
    available: [1],
    environment: env.name,
    platform: 'pc',
    total: job.rows.length,
  })
  row.status = status
  job.revision++
  await saveJob(root, job)
  return run.id
}

test('DSH Blob 和 ArrayBuffer 可读取用例、规则、任务、报告与截图', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-bytes-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const rows = await setup(root, 1)
  const job = planJob('单条执行', 'single', rows)
  await saveJob(root, job)
  const id = await record(root, job, 0, 'passed')
  for (const format of ['blob', 'arrayBuffer'] as const) {
    const { ctx, store } = fixture(root, format)
    const cases = await caseStore(ctx, 's', () => 's').load()
    assert.deepEqual(cases.errors, [])
    assert.deepEqual(cases.ruleErrors, [])
    assert.equal(cases.items[0].title, rows[0].title)
    assert.deepEqual(cases.items[0].resolvedRules, rules)
    const tasks = await jobStore(ctx, 's').load()
    assert.deepEqual(tasks.errors, [])
    assert.equal(tasks.jobs[0].id, job.id)
    const result = await store.load(tasks.jobs)
    assert.deepEqual(result.errors, [])
    assert.equal(result.reports[0].status, 'passed')
    const image = await readScreenshot(ctx, 's', id, 1, store.asset(id, 1))
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), png)
  }
})

test('只复制 docs 和 config 后，仍可查看截图和规则、复测原批次并更新整单', async (t) => {
  const parent = await mkdtemp(join(tmpdir(), 'caserelay-team-'))
  t.after(() => rm(parent, { recursive: true, force: true }))
  const root = join(parent, 'a'),
    peer = join(parent, 'b')
  const rows = await setup(root)
  const job = planJob('执行整单 CR-1234', 'batch', rows, 'local-private-prompt')
  await saveJob(root, job)
  const first = await record(root, job, 0, 'blocked')
  const listing = await fixture(root).store.load([])
  assert.deepEqual(listing.errors, [])
  const incomplete = { ...listing.reports[0], plan: undefined }
  assert.equal(indexRetests([], { [first]: incomplete }).originals.size, 0)
  const pending = indexRetests([], { [first]: listing.reports[0] })
  assert.equal(
    acceptanceResult(pending.originals.get(listing.reports[0].batch)!, pending)
      .summary,
    '通过 0 · 阻塞 1 · 未执行 1',
  )
  await record(root, job, 1, 'passed')
  const detail = join(
    root,
    reportFolder,
    env.name,
    rows[0].path.slice(0, -3) + '_' + hubBatchId(job.created, job.id) + '.md',
  )
  const raw = await readFile(detail, 'utf8')
  assert.doesNotMatch(
    raw,
    /local-|private-env|requestId|sessionId|originalBatchId|example\.org/,
  )
  assert.match(raw, /ruleSnapshots:/)
  for (const dir of ['docs', 'config'])
    await cp(join(root, dir), join(peer, dir), { recursive: true })
  const { ctx, store } = fixture(peer)
  const shared = await store.load([])
  assert.deepEqual(shared.errors, [])
  const db = Object.fromEntries(shared.reports.map((r) => [r.id, r]))
  const index = indexRetests([], db)
  const original = index.byReport.get(first)!
  assert.equal(original.original.preconditionBlocked, '列表非空')
  assert.deepEqual(original.task.rules, rules)
  assert.equal(acceptanceResult(original.job, index).label, '阻塞')
  const image = await readScreenshot(ctx, 's', first, 1, store.asset(first, 1))
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), png)
  const retry = retestPlan(index, [first])
  const task = {
    ...retry.rows[0].task!,
    version: 'fresh-version',
    environment: env,
  }
  const job2 = {
    ...planJob('复测', 'batch', [{ ...retry.rows[0], task }]),
    reuseRules: true,
  }
  await saveJob(peer, job2)
  const passed = await record(peer, job2, 0, 'passed')
  // 在保留各自本机队列和仅有 Markdown 的情况下，结论必须相同。
  for (const local of [[job], [job2]]) {
    const mixed = await store.load(local)
    assert.deepEqual(mixed.errors, [])
    const idx = indexRetests(
      local,
      Object.fromEntries(mixed.reports.map((r) => [r.id, r])),
    )
    assert.equal(idx.byReport.get(first)?.latest.id, passed)
    assert.equal(
      acceptanceResult(idx.byReport.get(first)!.job, idx).label,
      '通过',
    )
  }
  const result = await store.load([])
  assert.deepEqual(result.errors, [])
  const final = indexRetests(
    [],
    Object.fromEntries(result.reports.map((r) => [r.id, r])),
  )
  const history = final.byReport.get(first)!
  assert.deepEqual(
    history.attempts.map((r) => r.id),
    [first, passed],
  )
  assert.equal(history.latest.originalBatchId, hubBatchId(job.created, job.id))
  assert.equal(acceptanceResult(history.job, final).label, '通过')
  assert.equal(
    (await readdir(join(peer, '.caserelay'))).includes('reports'),
    false,
  )
  assert.equal(
    (await readdir(join(peer, reportFolder, env.name, 'batches'))).length,
    1,
  )
})

test('执行异常保留已有截图，单列批次统计，复测通过后保留原报告', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-error-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const job = planJob('整组执行', 'batch', await setup(root))
  await saveJob(root, job)
  await record(root, job, 0, 'passed')
  const id = await record(root, job, 1, 'error')
  const folder = join(root, reportFolder, env.name)
  const batchId = hubBatchId(job.created, job.id)
  const fields = frontmatter(
    await readFile(join(folder, 'batches', batchId + '.md'), 'utf8'),
  )
  assert.equal(fields.source, 'plugin')
  assert.equal(fields.ERROR, 1)
  assert.equal(fields.FAIL, 0)
  assert.equal(fields.completed, 2)
  const { store } = fixture(root)
  async function load() {
    const { reports, errors } = await store.load()
    assert.deepEqual(errors, [])
    return indexRetests([], Object.fromEntries(reports.map((r) => [r.id, r])))
  }
  const index = await load()
  const history = index.byReport.get(id)!
  assert.equal(history.original.status, 'error')
  assert.equal(history.original.text, '模型通信失败')
  assert.deepEqual(history.original.available, [1])
  assert.deepEqual(acceptanceResult(history.job, index), {
    label: '执行异常',
    summary: '通过 1 · 执行异常 1',
    tone: 'warning',
  })
  const retry = planJob('复测', 'batch', [
    {
      ...retestPlan(index, [id]).rows[0],
      task: { ...history.task, environment: env, version: 'fresh-version' },
    },
  ])
  await saveJob(root, retry)
  await record(root, retry, 0, 'passed')
  const after = await load()
  assert.equal(after.byReport.get(id)?.original.status, 'error')
  assert.equal(
    acceptanceResult(after.byReport.get(id)!.job, after).summary,
    '通过 2',
  )
})

test('保存单条重跑任务时核对历史执行异常，拒绝没有异常报告的业务失败', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-rerun-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const job = planJob('整单执行', 'batch', await setup(root))
  await saveJob(root, job)
  const id = await record(root, job, 0, 'error')
  const retry = planJob('重新执行', 'single', [rerunRow(job, id)])
  retry.rerunOf = job.id
  job.rows[0].status = 'failed'
  job.state = 'paused'
  job.revision++
  await saveJob(root, job)
  await saveJob(root, retry)
  const batch = hubBatchId(job.created, job.id)
  const file = join(
    root,
    reportFolder,
    env.name,
    job.rows[0].path.slice(0, -3) + '_' + batch + '.md',
  )
  const fields = frontmatter(await readFile(file, 'utf8'))
  assert.equal(fields.source, 'plugin')
  await writeFile(
    file,
    markdown({
      ...fields,
      status: 'FAIL',
      failureReason: '数量不符',
      steps: [
        {
          action: '点击',
          expected: '已选中',
          actual: '数量不符',
          status: 'FAIL',
        },
      ],
    }),
  )
  await assert.rejects(
    saveJob(root, { ...retry, id: randomUUID() }),
    /只能重新执行/,
  )
})

async function finish(root: string, job: Job) {
  job.state = 'finished'
  job.revision++
  await saveJob(root, job)
}

test('物理删除只移除任务文件，保留归档和截图，原任务移除后复测仍能单条重跑', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-delete-job-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const rows = await setup(root)
  const source = planJob('整单执行', 'batch', rows, '原任务说明')
  await saveJob(root, source)
  const first = await record(root, source, 0, 'blocked')
  await record(root, source, 1, 'passed')
  await finish(root, source)
  const { ctx, store } = fixture(root)
  const tasks = jobStore(ctx, 's')
  const file = join(root, '.caserelay/tasks', source.id + '.json')
  const checks = join(root, '.caserelay/checks', first, '1.png')
  async function load() {
    const { jobs, errors } = await tasks.load()
    assert.deepEqual(errors, [])
    const data = await store.load(jobs)
    assert.deepEqual(data.errors, [])
    return {
      jobs,
      index: indexRetests(
        jobs,
        Object.fromEntries(data.reports.map((r) => [r.id, r])),
      ),
    }
  }
  const start = await load()
  const retry = planJob('复测', 'batch', retestPlan(start.index, [first]).rows)
  await saveJob(root, retry)
  await assert.rejects(tasks.remove(source), /关联复测/)
  const issue = await record(root, retry, 0, 'error')
  await finish(root, retry)
  const original = await readFile(file)
  await assert.rejects(tasks.remove({ ...source, revision: 1 }), /任务已变化/)
  await assert.rejects(
    jobStore(ctx, 's', () => false).remove(source),
    /工作区已切换/,
  )
  assert.deepEqual(await readFile(file), original)
  await tasks.remove(source)
  await assert.rejects(readFile(file), { code: 'ENOENT' })
  await assert.rejects(tasks.remove(source), /任务已变化/)
  assert.deepEqual(await readFile(checks), png)
  assert.ok(
    (await readFile(join(root, 'docs/cases', rows[0].path), 'utf8')).includes(
      rows[0].title,
    ),
  )
  const after = await load()
  assert.deepEqual(
    after.jobs.map((j) => j.id),
    [retry.id],
  )
  const history = after.index.byReport.get(first)!
  assert.equal(history.latest.id, issue)
  assert.equal(history.latest.batch, retry.id)
  assert.deepEqual(history.task.rules, rules)
  assert.equal(
    acceptanceResult(history.job, after.index).summary,
    '通过 1 · 执行异常 1',
  )
  assert.deepEqual(
    Buffer.from(
      await (
        await readScreenshot(ctx, 's', first, 1, store.asset(first, 1))
      ).arrayBuffer(),
    ),
    png,
  )
  const next = planJob('重新执行', 'single', [rerunRow(after.jobs[0], issue)])
  next.rerunOf = retry.id
  await saveJob(root, next)
  await assert.rejects(tasks.remove(after.jobs[0]), /关联复测/)
  const passed = await record(root, next, 0, 'passed')
  await finish(root, next)
  await tasks.remove(after.jobs[0])
  await tasks.remove(next)
  const final = await load()
  assert.equal(final.jobs.length, 0)
  const shared = final.index.byReport.get(first)!
  assert.equal(shared.latest.id, passed)
  assert.equal(acceptanceResult(shared.job, final.index).label, '通过')
})

test('未结束的任务不可删除，终止后可删除并保留已归档的部分结果', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-archive-check-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const rows = await setup(root)
  const { ctx, store } = fixture(root)
  const tasks = jobStore(ctx, 's')
  const job = planJob('整单执行', 'batch', rows)
  await saveJob(root, job)
  await assert.rejects(tasks.remove(job), /只能删除/)
  await assert.rejects(tasks.remove({ ...job, id: '../other' }), /编号或版本/)
  job.state = 'paused'
  job.revision++
  await saveJob(root, job)
  await assert.rejects(tasks.remove(job), /只能删除/)
  job.state = 'stopped'
  job.revision++
  await saveJob(root, job)
  await tasks.remove(job)
  assert.equal((await tasks.load()).jobs.length, 0)
  const batch = planJob('整单执行', 'batch', rows)
  await saveJob(root, batch)
  const id = await record(root, batch, 0, 'passed')
  batch.state = 'stopped'
  batch.revision++
  await saveJob(root, batch)
  await tasks.remove(batch)
  const history = await store.load()
  const index = indexRetests(
    [],
    Object.fromEntries(history.reports.map((r) => [r.id, r])),
  )
  assert.equal(
    acceptanceResult(index.byReport.get(id)!.job, index).summary,
    '通过 1 · 未执行 1',
  )
})

test('先删报告仍可删除已通过的单条任务，保留原始截图', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-task-without-report-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const [row] = await setup(root)
  const { ctx, store } = fixture(root)
  const tasks = jobStore(ctx, 's')
  const job = planJob('单条执行', 'single', [row])
  await saveJob(root, job)
  const id = await record(root, job, 0, 'passed')
  await finish(root, job)
  await store.remove((await store.load([job])).reports[0])
  await tasks.remove(job)
  assert.equal((await tasks.load()).jobs.length, 0)
  assert.deepEqual(
    await readFile(join(root, '.caserelay/checks', id, '1.png')),
    png,
  )
})

test('缺少批次清单和截图、报告损坏时仍可删除任务，保留现有归档', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-task-incomplete-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const rows = await setup(root)
  const { ctx, store } = fixture(root)
  const tasks = jobStore(ctx, 's')
  const batch = planJob('整单执行', 'batch', rows)
  await saveJob(root, batch)
  const id = await record(root, batch, 0, 'passed')
  await record(root, batch, 1, 'passed')
  await finish(root, batch)
  await store.load([batch])
  const token = hubBatchId(batch.created, batch.id)
  const folder = join(root, reportFolder, env.name)
  const report = join(folder, rows[1].path.slice(0, -3) + '_' + token + '.md')
  await rm(join(folder, 'batches', token + '.md'))
  await rm(join(root, reportFolder, store.asset(id, 1)!))
  await writeFile(report, '损坏的归档')
  await tasks.remove(batch)
  assert.equal((await tasks.load()).jobs.length, 0)
  assert.equal(await readFile(report, 'utf8'), '损坏的归档')
})

test('一键清空先校验整批任务，保留未结束的复测、原任务和已归档的结果', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-clear-tasks-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const rows = await setup(root)
  const { ctx, store } = fixture(root)
  const tasks = jobStore(ctx, 's')
  const source = planJob('原任务', 'single', [rows[0]])
  await saveJob(root, source)
  const id = await record(root, source, 0, 'blocked')
  await finish(root, source)
  const original = (await store.load([source])).reports[0]
  const index = indexRetests([source], { [id]: original })
  const retry = planJob('复测', 'batch', retestPlan(index, [id]).rows)
  await saveJob(root, retry)
  const done = planJob('已通过', 'single', [rows[1]])
  await saveJob(root, done)
  const passed = await record(root, done, 0, 'passed')
  await finish(root, done)
  const stopped = planJob('已终止', 'single', [rows[0]])
  await saveJob(root, stopped)
  stopped.state = 'stopped'
  stopped.revision++
  await saveJob(root, stopped)

  await assert.rejects(tasks.remove([done, retry]), /只能删除/)
  await assert.rejects(tasks.remove([done, source]), /关联复测/)
  await assert.rejects(
    tasks.remove([done, { ...stopped, revision: 1 }]),
    /任务已变化/,
  )
  await assert.rejects(tasks.remove([done, done]), /编号或版本/)
  await assert.rejects(tasks.remove([]), /没有可删除/)
  const current = await tasks.load()
  assert.equal(current.jobs.length, 4)
  const targets = removableJobs(current.jobs)
  assert.deepEqual(
    new Set(targets.map((job) => job.id)),
    new Set([done.id, stopped.id]),
  )
  await tasks.remove(targets)
  const remaining = await tasks.load()
  assert.deepEqual(
    new Set(remaining.jobs.map((job) => job.id)),
    new Set([source.id, retry.id]),
  )
  const history = await store.load(remaining.jobs)
  assert.deepEqual(
    new Set(history.reports.map((r) => r.id)),
    new Set([id, passed]),
  )
  assert.deepEqual(
    await readFile(join(root, reportFolder, store.asset(passed, 1)!)),
    png,
  )
})

test('用例列表删除会解除关联、保留报告和规则，并避免复用仍有报告的编号', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-case-delete-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const rows = await setup(root)
  const { ctx, store } = fixture(root)
  const cases = caseStore(ctx, 's', () => 's')
  const dir = join(root, 'docs/cases')
  const first = join(dir, rows[0].path)
  const before = await readFile(first, 'utf8')
  await writeFile(
    first,
    before.replace('title:', 'relatedCases: [jira/CR-1234/CASE-0002]\ntitle:'),
  )
  const item = (await cases.load()).items[1]
  const job = planJob('单条执行', 'single', [rows[1]])
  await saveJob(root, job)
  await assert.rejects(cases.remove(item), /仍有任务/)
  await record(root, job, 0, 'passed')
  await finish(root, job)
  await assert.rejects(
    deleteCase(root, { ...item, path: '../' + item.path }),
    /路径无效/,
  )
  await assert.rejects(
    cases.remove({ ...item, source: item.source + ' ' }),
    /已被修改/,
  )
  await cases.remove(item)
  const current = await cases.load()
  assert.equal(current.items.length, 1)
  assert.doesNotMatch(current.items[0].source, /relatedCases/)
  assert.equal(current.library.length, 1)
  assert.equal((await store.load()).reports[0].path, item.path)
  const file = await saveCase(root, {
    folder: 'jira/CR-1234',
    source: null,
    fields: item,
  })
  assert.equal(file, 'CASE-0003.md')
})

test('批量删除先校验整批用例，拒绝重复、过期、越界或执行中的选择', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-case-selection-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const rows = await setup(root)
  const { ctx } = fixture(root)
  const cases = caseStore(ctx, 's', () => 's')
  const { items } = await cases.load()
  const [first, last] = items
  await assert.rejects(cases.remove([]), /没有可删除/)
  await assert.rejects(cases.remove([first, first]), /路径重复/)
  await assert.rejects(
    cases.remove([first, { ...last, path: '../' + last.path }]),
    /路径无效/,
  )
  await assert.rejects(
    cases.remove([first, { ...last, source: last.source + ' ' }]),
    /CASE-0002\.md 已被修改/,
  )
  await assert.rejects(
    caseStore(ctx, 's', () => 'other').remove(items),
    /工作区已切换/,
  )
  await saveJob(root, planJob('执行中', 'single', [rows[1]]))
  await assert.rejects(cases.remove(items), /仍有任务.*CASE-0002/)
  assert.deepEqual((await cases.load()).items, items)
})

test('跨阶段批量删除只移除所选路径，一次解除多条关联并保留历史报告', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-case-bulk-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const rows = await setup(root)
  const { ctx, store } = fixture(root)
  const cases = caseStore(ctx, 's', () => 's')
  const job = planJob('已结束', 'single', [rows[0]])
  await saveJob(root, job)
  await record(root, job, 0, 'passed')
  await finish(root, job)
  const dir = join(root, 'docs/cases')
  const group = 'regression/tasks/edit/'
  await mkdir(join(dir, group), { recursive: true })
  const a = rows[0].path.slice(0, -3)
  const b = group + 'CASE-0001'
  const kept = group + 'CASE-0002'
  const source = await readFile(join(dir, rows[0].path), 'utf8')
  for (const [key, refs] of [
    [a, b],
    [b, a],
    [rows[1].path.slice(0, -3), [a, kept, b].join(', ')],
    [kept, [a, b].join(', ')],
  ]) {
    await writeFile(
      join(dir, key + '.md'),
      source.replace('title:', `relatedCases: [${refs}]\ntitle:`),
    )
  }
  const { items } = await cases.load()
  const chosen = items.filter((item) => item.path.endsWith('CASE-0001.md'))
  assert.equal(chosen.length, 2)
  await cases.remove(chosen)
  const current = await cases.load()
  assert.deepEqual(current.errors, [])
  assert.deepEqual(
    current.items.map((item) => item.path),
    [rows[1].path, kept + '.md'],
  )
  assert.deepEqual(current.items[0].relatedCases, [kept])
  assert.doesNotMatch(current.items[1].source, /relatedCases/)
  assert.equal(current.library.length, 1)
  assert.equal((await store.load()).reports[0].path, rows[0].path)
})

test('批量删除先校验所有报告，跨批次分别重算或移除汇总', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-bulk-delete-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const rows = await setup(root, 3)
  const job = planJob('验收', 'batch', rows)
  await saveJob(root, job)
  const a = await record(root, job, 0, 'passed')
  const b = await record(root, job, 1, 'blocked')
  const keep = await record(root, job, 2, 'passed')
  await finish(root, job)
  const other = planJob('另一批', 'batch', rows.slice(0, 2))
  await saveJob(root, other)
  const c = await record(root, other, 0, 'passed')
  const d = await record(root, other, 1, 'passed')
  const { store } = fixture(root)
  const { reports } = await store.load([job, other])
  const selected = [a, b, c, d].map((id) => reports.find((r) => r.id === id)!)
  const folder = join(root, reportFolder)
  const summary = (r: Report) =>
    join(folder, env.name, 'batches', r.batchId + '.md')
  const before = await readFile(summary(selected[0]), 'utf8')
  await assert.rejects(store.remove([]), /没有可删除/)
  await assert.rejects(store.remove([selected[0], selected[0]]), /重复/)
  await assert.rejects(store.remove(selected), /仍有任务/)
  await finish(root, other)
  const last = selected[3]
  const file = join(
    folder,
    env.name,
    last.path.slice(0, -3) + '_' + last.batchId + '.md',
  )
  const source = await readFile(file, 'utf8')
  await writeFile(file, source + '\n')
  await assert.rejects(store.remove(selected), /已变化/)
  assert.equal(await readFile(summary(selected[0]), 'utf8'), before)
  assert.equal((await store.load()).reports.length, 5)
  await writeFile(file, source)
  await store.remove([...selected.slice(0, 3), { ...last }])
  const remaining = (await store.load()).reports
  assert.deepEqual(
    remaining.map((r) => r.id),
    [keep],
  )
  const fields = frontmatter(await readFile(summary(remaining[0]), 'utf8'))
  assert.equal(fields.completed, 1)
  assert.equal(fields.PASS, 1)
  assert.equal(fields.BLOCKED, 0)
  assert.equal(fields.remaining, 2)
  await assert.rejects(readFile(summary(last)), { code: 'ENOENT' })
  assert.deepEqual(await readFile(join(folder, remaining[0].assets![1])), png)
  for (const r of selected) {
    await assert.rejects(readFile(join(folder, r.assets![1])), {
      code: 'ENOENT',
    })
    assert.deepEqual(
      await readFile(join(root, '.caserelay/checks', r.id, '1.png')),
      png,
    )
  }
})

test('批量删除原报告须显式选中后续复测，未选报告不受影响', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-bulk-retest-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const job = planJob('验收', 'batch', await setup(root))
  await saveJob(root, job)
  const id = await record(root, job, 0, 'blocked')
  const keep = await record(root, job, 1, 'passed')
  await finish(root, job)
  const { store } = fixture(root)
  const { reports } = await store.load([job])
  const index = indexRetests(
    [job],
    Object.fromEntries(reports.map((r) => [r.id, r])),
  )
  const retry = planJob('复测', 'batch', retestPlan(index, [id]).rows)
  await saveJob(root, retry)
  const latest = await record(root, retry, 0, 'passed')
  await finish(root, retry)
  await assert.rejects(store.remove(reports), /关联复测/)
  const list = (await store.load()).reports
  assert.equal(list.length, 3)
  await store.remove([id, latest].map((key) => list.find((r) => r.id === key)!))
  assert.deepEqual(
    (await store.load()).reports.map((r) => r.id),
    [keep],
  )
})

test('删除指定报告只清理本条归档截图，重算剩余统计，最后一份删除后移除汇总', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-report-delete-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const rows = await setup(root)
  const job = planJob('整单执行', 'batch', rows)
  await saveJob(root, job)
  const a = await record(root, job, 0, 'passed')
  const b = await record(root, job, 1, 'blocked')
  const { store } = fixture(root)
  const listing = await store.load([job])
  const report = listing.reports.find((r) => r.id === b)!
  const folder = join(root, reportFolder)
  const summary = join(folder, env.name, 'batches', report.batchId + '.md')
  await assert.rejects(store.remove(report), /仍有任务/)
  await finish(root, job)
  const path = [
    reportFolder,
    env.name,
    report.path.slice(0, -3) + '_' + report.batchId + '.md',
  ].join('/')
  const file = join(root, path)
  const source = await readFile(file, 'utf8')
  await writeFile(file, source + '\n')
  await assert.rejects(store.remove(report), /已变化/)
  await writeFile(file, source)
  await assert.rejects(
    deleteReport(root, { path: 'docs/cases/' + report.path, source }),
    /只能删除/,
  )
  await store.remove(report)
  await assert.rejects(readFile(file), { code: 'ENOENT' })
  await assert.rejects(readFile(join(folder, report.assets![1])), {
    code: 'ENOENT',
  })
  assert.deepEqual(
    await readFile(join(root, '.caserelay/checks', b, '1.png')),
    png,
  )
  assert.ok(await readFile(join(root, 'docs/cases', report.path)))
  const fields = frontmatter(await readFile(summary, 'utf8'))
  assert.equal(fields.completed, 1)
  assert.equal(fields.total, 2)
  assert.equal(fields.remaining, 1)
  assert.equal(fields.PASS, 1)
  assert.equal(fields.BLOCKED, 0)
  const { reports, errors } = await store.load()
  assert.deepEqual(errors, [])
  assert.deepEqual(
    reports.map((r) => r.id),
    [a],
  )
  assert.deepEqual(await readFile(join(folder, reports[0].assets![1])), png)
  const index = indexRetests([], { [a]: reports[0] })
  assert.notEqual(
    acceptanceResult(index.byReport.get(a)!.job, index).label,
    '通过',
  )
  await store.remove({ ...reports[0] })
  await assert.rejects(readFile(summary), { code: 'ENOENT' })
  assert.deepEqual((await store.load([job])).reports, [])
})

test('删除复测报告后恢复上次结论，原报告有复测时拒绝删除', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-delete-retest-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const rows = await setup(root)
  const job = planJob('验收', 'single', [rows[0]])
  await saveJob(root, job)
  const id = await record(root, job, 0, 'blocked')
  await finish(root, job)
  const { store } = fixture(root)
  const original = (await store.load([job])).reports[0]
  const index = indexRetests([job], { [id]: original })
  const retry = planJob('复测', 'batch', retestPlan(index, [id]).rows)
  await saveJob(root, retry)
  const latest = await record(root, retry, 0, 'passed')
  await finish(root, retry)
  await assert.rejects(store.remove(original), /关联复测/)
  const list = (await store.load()).reports
  await store.remove(list.find((r) => r.id === latest)!)
  const restored = (await store.load([job, retry])).reports
  assert.equal(restored.length, 1)
  assert.equal(
    indexRetests([job, retry], { [id]: restored[0] }).byReport.get(id)?.latest
      .status,
    'blocked',
  )
  await store.remove(original)
  assert.equal((await store.load()).reports.length, 0)
})

test('Skills 汇总表只撤下选中明细，保留同批报告和分组统计', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-delete-skill-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const rows = await setup(root, 3)
  const folder = join(root, reportFolder, env.name)
  const batchId = '2026-12-22_102920_e51a92bf'
  const fields = {
    title: '批量验收',
    environment: env.name,
    site: 'demo',
    batchId,
    executedAt: new Date().toISOString(),
  }
  const summary = join(folder, 'batches', batchId + '.md')
  await mkdir(join(folder, 'batches'), { recursive: true })
  await mkdir(join(folder, 'jira/CR-1234'), { recursive: true })
  const body = ['|1|3|3|0|0|0|']
  for (const row of rows) {
    const key = row.path.slice(0, -3)
    const file = key + '_' + batchId + '.md'
    await writeFile(
      join(folder, file),
      markdown({ ...fields, caseKey: key, tool: 'Ego Lite', status: 'PASS' }),
    )
    body.push(
      '| 1 | [' +
        key +
        '](../../../../cases/' +
        key +
        '.md) | PASS | [查看报告](../' +
        file +
        ') |',
    )
  }
  await writeFile(
    summary,
    markdown({ ...fields, total: 3, completed: 3, PASS: 3 }, body.join('\n')),
  )
  const { store } = fixture(root)
  const list = await store.load()
  assert.equal(list.reports.length, 3)
  await store.remove(list.reports.slice(0, 2))
  const updated = await readFile(summary, 'utf8')
  assert.match(updated, /\|1\|3\|1\|0\|0\|2\|/)
  assert.equal(updated.match(/查看报告/g)?.length, 1)
  assert.equal(frontmatter(updated).PASS, 1)
  await store.remove(list.reports[2])
  await assert.rejects(readFile(summary), { code: 'ENOENT' })
})

test('删除报告拒绝穿过附件目录链接，不会丢失明细或外部文件', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-delete-link-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const [row] = await setup(root)
  const key = row.path.slice(0, -3)
  const path = reportFolder + '/development/' + key + '_demo.md'
  const dir = join(root, reportFolder, 'development/jira/CR-1234')
  await mkdir(dir, { recursive: true })
  const outside = join(root, 'other')
  await mkdir(join(outside, 'CASE-0001_demo'), { recursive: true })
  const image = join(outside, 'CASE-0001_demo', '01.png')
  await writeFile(image, png)
  await symlink(outside, join(dir, 'assets'), 'junction')
  const source = markdown({
    caseKey: key,
    environment: env.name,
    site: 'demo',
    title: row.title,
    tool: 'Ego Lite',
    status: 'PASS',
    executedAt: new Date().toISOString(),
    steps: [
      {
        action: '编辑',
        expected: '保存',
        actual: '已保存',
        status: 'PASS',
        screenshot: './assets/CASE-0001_demo/01.png',
      },
    ],
  })
  await writeFile(join(root, path), source)
  await assert.rejects(deleteReport(root, { path, source }), /符号链接/)
  assert.equal(await readFile(join(root, path), 'utf8'), source)
  assert.deepEqual(await readFile(image), png)
})

test('本地 JSON 报告可删除，切换会话后旧面板无法删除', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-legacy-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const [row] = await setup(root)
  const id = randomUUID()
  const dir = join(root, '.caserelay/reports')
  await mkdir(dir, { recursive: true })
  const file = join(dir, id + '.json')
  await writeFile(
    file,
    JSON.stringify({
      id,
      batch: id,
      title: row.title,
      path: row.path,
      total: 1,
      environment: env.name,
      platform: 'pc',
      started: Date.now(),
      status: 'failed',
      text: '1. FAIL 保存失败',
      actions: ['编辑'],
      expected: ['保存'],
      available: [],
    }),
  )
  const { ctx, store } = fixture(root)
  const { reports } = await store.load()
  assert.equal(reports[0].id, id)
  await assert.rejects(
    reportStore(ctx, 's', () => false).remove(reports[0]),
    /工作区已切换/,
  )
  await store.remove(reports[0])
  await assert.rejects(readFile(file), { code: 'ENOENT' })
})

test('只修正旧插件未收到步骤回执的传输错误，保留明确的失败断言', () => {
  const caseKey = 'jira/CR-1/CASE-0001'
  const path = 'ft/' + caseKey + '_first.md'
  const fields = {
    caseKey,
    reportId: randomUUID(),
    tool: 'Ego Lite',
    site: 'demo',
    title: '筛选',
    environment: 'ft',
    executedAt: new Date().toISOString(),
    status: 'FAIL',
    failureReason: 'DeepSeek Messages transport failed',
  }
  const read = (extra = {}) =>
    readMarkdownReport(path, markdown({ ...fields, ...extra }))
  assert.equal((read() as Report).status, 'error')
  const steps = [
    {
      action: '打开',
      expected: '显示',
      actual: fields.failureReason,
      status: 'FAIL',
    },
  ]
  assert.equal((read({ steps }) as Report).status, 'failed')
  assert.throws(() => read({ status: 'ERROR', steps }), /报告与步骤状态不一致/)
})

test('读取其他工具的 Hub 明细，拒绝附件越界与环境混用', () => {
  const caseKey = 'jira/CR-1/CASE-0001',
    path = 'ft/' + caseKey + '_2026-01-01_111111_111.md'
  const fields = {
    title: '示例',
    site: 'demo',
    environment: 'ft',
    tool: 'Playwright',
    executedAt: '2026-01-01T11:11:11Z',
    caseKey,
    status: 'FLAKY',
  }
  const r = readMarkdownReport(path, markdown(fields))
  assert.ok('status' in r && r.status === 'flaky')
  assert.throws(() =>
    readMarkdownReport(path, markdown({ ...fields, environment: 'pre' })),
  )
  assert.throws(() =>
    readMarkdownReport(
      path,
      markdown({
        ...fields,
        status: 'PASS',
        steps: [
          {
            action: '操作',
            expected: '预期',
            actual: '实际',
            status: 'PASS',
            screenshot: '../../a.png',
          },
        ],
      }),
    ),
  )
})

test('报告列表保留不同环境下同名文件的路径及校验错误', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-report-errors-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const paths = ['development', 'staging'].map(
    (env) => reportFolder + '/' + env + '/jira/T-1/CASE-0001.md',
  )
  for (const file of paths) {
    await mkdir(join(root, file, '..'), { recursive: true })
    await writeFile(
      join(root, file),
      markdown({
        source: 'script',
        title: 'sample',
        site: 'demo',
        environment: 'development',
        executedAt: '2026-12-30T06:42:20.123Z',
        duration: -1,
      }),
    )
  }
  const { errors } = await fixture(root).store.load()
  assert.equal(errors.length, 2)
  const english = errors.map((e) => renderNotice(e, dictionaryText('en')))
  for (const path of paths)
    assert.ok(
      english.some((text) => text.includes(path)),
      english.join('\n'),
    )
  for (const e of errors) {
    assert.match(renderNotice(e), /无效的报告字段 duration/)
    assert.match(
      renderNotice(e, dictionaryText('en')),
      /Invalid report field duration/,
    )
  }
})
