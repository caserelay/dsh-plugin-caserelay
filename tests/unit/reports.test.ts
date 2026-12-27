import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { saveReport } from '@/host/reports'
import { parseReport, reportFolder } from '@/shared/reports'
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
  const file = join(root, reportFolder, report.id + '.json')
  await saveReport(root, { ...report, status: 'unknown', available: [] })
  assert.equal(JSON.parse(await readFile(file, 'utf8')).status, 'unknown')
  await saveReport(root, { ...report, config: { private: true } })
  await saveReport(root, { ...report, status: 'failed' })
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), report)
  await assert.rejects(
    saveReport(root, { ...report, started: report.started + 1 }),
    /冲突/,
  )
})

test('报告目录拒绝符号链接', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-links-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await symlink(root, join(root, '.caserelay'), 'junction')
  await assert.rejects(saveReport(root, report), /符号链接/)
})
