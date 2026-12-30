import test from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdtemp,
  readFile,
  rm,
  symlink,
  mkdir,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { readMarkdownReport, frontmatter } from '@/shared/markdown-report'
import { hubBatchId } from '@/shared/reports'
import { saveReport } from '@/host/reports'
import {
  outcomeLabel,
  parseReport,
  reportFolder,
  reportsForCase,
  summarizeOutcomes,
} from '@/shared/reports'
import { evidenceSummary, stepPlan } from '@/client/utils/evidence'
import { paginateReports } from '@/client/utils/reportPagination'
import type { Report } from '@/types/reports'

const report: Report = {
  id: randomUUID(),
  batch: randomUUID(),
  total: 2,
  started: Date.now(),
  path: 'jira/DEMO-123/CASE-0001.md',
  title: '添加待办',
  environment: 'ft',
  platform: 'pc',
  status: 'passed',
  text: '1. PASS OK',
  actions: ['添加待办'],
  expected: ['新增一条待办'],
  available: [1],
}

const listing = { query: '', exceptions: false, requested: 1, size: 10 }

test('按批次分页，同批次的多条报告即使不相邻也不会跨页', () => {
  const reports = Array.from({ length: 11 }, () => ({
    ...report,
    id: randomUUID(),
    batch: randomUUID(),
  }))
  const other = { ...reports[9], id: randomUUID() }
  const input = [...reports, other]
  const first = paginateReports(input, listing)
  assert.equal(first.total, 11)
  assert.equal(first.pages, 2)
  assert.equal(first.rows.length, 10)
  assert.deepEqual(first.rows[9].visible, [other, reports[9]])
  const second = paginateReports(input, { ...listing, requested: 2 })
  assert.deepEqual(
    second.rows.map((r) => r.visible),
    [[reports[10]]],
  )
})

test('异常和搜索仅计入匹配批次，统计仍包含该批次全部结果', () => {
  const failure = {
    ...report,
    id: randomUUID(),
    title: '更新待办',
    status: 'failed' as const,
  }
  const input = [
    { ...report, batch: randomUUID(), id: randomUUID() },
    failure,
    report,
  ]
  const result = paginateReports(input, {
    ...listing,
    exceptions: true,
    query: ' 更新 ',
  })
  assert.equal(result.total, 1)
  assert.deepEqual(result.rows[0].visible, [failure])
  assert.deepEqual(result.rows[0].rows, [failure, report])
  assert.equal(
    paginateReports(input, { ...listing, query: '添加', exceptions: true })
      .total,
    0,
  )
  assert.equal(
    paginateReports(input, { ...listing, query: 'case-0001' }).total,
    2,
  )
})

test('详情返回按报告 ID 查找当前页，新增批次时跟随原报告，目标移除时回到有效页', () => {
  const input = Array.from({ length: 21 }, () => ({
    ...report,
    id: randomUUID(),
    batch: randomUUID(),
  }))
  const target = { ...listing, requested: 2, targetId: input[19].id }
  assert.equal(paginateReports(input, target).page, 2)
  const updated = [
    { ...report, id: randomUUID(), batch: randomUUID() },
    ...input,
  ]
  const result = paginateReports(updated, target)
  assert.equal(result.page, 3)
  assert.equal(result.rows[0].visible[0].id, target.targetId)
  assert.equal(paginateReports(updated, { ...target, size: 20 }).page, 2)
  assert.equal(paginateReports(input.slice(0, 9), target).page, 1)
  assert.equal(paginateReports([], target).total, 0)
})

test('前置阻塞现场与步骤截图分开，未执行的步骤不计缺图', () => {
  const reason = '列表非空，不满足前置条件，未执行任何用例操作。'
  const blocked = {
    ...report,
    status: 'blocked',
    actions: ['新增', '删除', '再新增'],
    expected: ['1', '0', '1'],
    text: '',
    preconditionBlocked: reason,
  }
  const saved = parseReport(blocked)
  assert.equal(outcomeLabel(saved), '前置条件阻塞')
  assert.deepEqual(evidenceSummary(saved), {
    summary: '已保存阻塞现场 · 未执行 3 步',
    missing: [],
  })
  assert.throws(() => parseReport({ ...blocked, status: 'passed' }))
  assert.throws(() => parseReport({ ...blocked, available: [1, 2] }))
  assert.throws(() => parseReport({ ...report, cleanupIssue: '残留数据' }))
  const original = {
    ...blocked,
    preconditionBlocked: undefined,
    text: '1. BLOCKED ' + reason + '\n2. BLOCKED 未执行\n3. BLOCKED 未执行',
  }
  assert.deepEqual(parseReport(original), saved)
  assert.equal(
    parseReport({ ...original, available: [1, 2] }).preconditionBlocked,
    undefined,
  )
  assert.equal(
    parseReport({ ...original, text: '1. BLOCKED 前置条件已满足，提交时受阻' })
      .preconditionBlocked,
    undefined,
  )
})

test('中途受阻只核验到受阻步骤，不能仅因回执缺失就推断未执行', () => {
  const text = '1. PASS 已新增\n2. BLOCKED 无删除权限'
  const saved = parseReport({
    ...report,
    status: 'blocked',
    text,
    actions: ['新增', '删除', '再新增'],
    expected: ['1', '0', '1'],
  })
  assert.deepEqual(evidenceSummary(saved), {
    summary: '步骤截图 1 / 2 · 未执行 1 步',
    missing: [2],
  })
  assert.equal(stepPlan(text, 3).reached, 2)
  assert.equal(stepPlan('1. FAIL 标题错误', 3).reached, 1)
  assert.equal(stepPlan('1. PASS 已新增', 3).reached, 3)
  assert.equal(stepPlan('回执丢失', 3).reached, 3)
})

test('按处理数显示进度，失败优先于阻塞，仅全部通过为绿色', () => {
  const passed = { status: 'passed' } as const
  const blocked = { status: 'blocked' } as const
  assert.deepEqual(summarizeOutcomes([blocked]), {
    completed: 1,
    summary: '通过 0 · 阻塞 1',
    tone: 'warning',
  })
  assert.equal(
    summarizeOutcomes([passed, blocked, { status: 'failed' }]).tone,
    'danger',
  )
  assert.equal(summarizeOutcomes([passed, {}]).tone, 'info')
  assert.equal(summarizeOutcomes([passed]).tone, 'success')
  assert.equal(summarizeOutcomes([{ status: 'unknown' }]).tone, 'warning')
  assert.equal(summarizeOutcomes([{ status: 'cancelled' }]).tone, 'neutral')
  assert.deepEqual(summarizeOutcomes([passed, {}], true), {
    completed: 1,
    summary: '通过 1 · 未执行 1',
    tone: 'neutral',
  })
})

test('按完整路径关联单次和批量报告，跨环境和平台按最新执行时间排序', () => {
  const single = {
    ...report,
    id: randomUUID(),
    total: 1,
    started: report.started + 1,
    title: '修改后的标题',
    environment: 'pre',
    platform: 'mb',
    status: 'failed',
  } as const
  const other = {
    ...report,
    id: randomUUID(),
    path: 'jira/DEMO-124/CASE-0001.md',
  }
  const regression = {
    ...report,
    id: randomUUID(),
    path: 'regression/tasks/add/CASE-0001.md',
  }
  const reports = Object.fromEntries(
    [report, other, single, regression].map((r) => [r.id, r]),
  )
  assert.deepEqual(reportsForCase(reports, report.path), [single, report])
  assert.deepEqual(reportsForCase(reports, regression.path), [regression])
  assert.deepEqual(reportsForCase(reports, 'jira/DEMO-125/CASE-0001.md'), [])
})

test('报告校验任务路径、步骤与通过证据', () => {
  for (const patch of [
    { id: '../escape' },
    { path: '../CASE-0001.md' },
    { expected: [] },
    { available: [] },
    { available: [1, 1] },
    { available: [2] },
  ])
    assert.throws(() => parseReport({ ...report, ...patch }))
})

test('缺图可以补齐，重复回执不覆盖已确认结果', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-reports-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const one = { ...report, total: 1 }
  await mkdir(join(root, 'config/env'), { recursive: true })
  await writeFile(
    join(root, 'config/env/default.json'),
    JSON.stringify({ site: 'demo' }),
  )
  const rel =
    'ft/' +
    report.path.slice(0, -3) +
    '_' +
    hubBatchId(report.started, report.batch) +
    '.md'
  const file = join(root, reportFolder, rel)
  await saveReport(root, { ...one, status: 'unknown', available: [] })
  assert.equal(frontmatter(await readFile(file, 'utf8')).status, 'UNKNOWN')
  const dir = join(root, '.caserelay/checks', one.id)
  await mkdir(dir, { recursive: true })
  await writeFile(
    join(dir, '1.png'),
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  )
  await saveReport(root, { ...one, config: { private: true } })
  await saveReport(root, { ...one, status: 'failed' })
  const source = await readFile(file, 'utf8')
  const saved = readMarkdownReport(rel, source)
  assert.equal(saved.title, one.title)
  assert.ok('status' in saved && saved.status === 'passed')
  assert.doesNotMatch(source, /private|requestId|sessionId/)
  assert.equal(frontmatter(source).singleCase, true)
  await assert.rejects(saveReport(root, { ...one, id: randomUUID() }), /冲突/)
})

test('报告目录拒绝符号链接', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-links-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await symlink(root, join(root, '.caserelay'), 'junction')
  await assert.rejects(saveReport(root, report), /符号链接/)
})
