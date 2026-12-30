import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { randomUUID } from 'node:crypto'
import { saveJob } from '@/host/jobs'
import { saveReport } from '@/host/reports'
import { planJob } from '@/client/tasks/queue'
import { reportStore } from '@/client/dsh/reports'
import { readScreenshot } from '@/client/dsh/probe'
import { indexRetests, acceptanceResult, retestPlan } from '@/shared/retests'
import { readMarkdownReport, markdown } from '@/shared/markdown-report'
import { hubBatchId, reportFolder } from '@/shared/reports'
import type { ClientContext } from '@/types/dsh/client'
import type { JobRow, Job } from '@/types/jobs'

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

function fixture(root: string) {
  const ctx = {
    sessions: { list: { getSnapshot: () => ({ byId: { s: { cwd: root } } }) } },
    remote: {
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
        readBytes: async (_: string, { path }: { path: string }) => ({
          ok: true,
          value: { absolutePath: path, eof: true, data: await readFile(path) },
        }),
      },
    },
  } as unknown as ClientContext
  return { ctx, store: reportStore(ctx, 's') }
}

async function setup(root: string) {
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
  for (const n of [1, 2]) {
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
  status: 'blocked' | 'passed',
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
    text: status === 'passed' ? '1. PASS 已选中' : '',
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
