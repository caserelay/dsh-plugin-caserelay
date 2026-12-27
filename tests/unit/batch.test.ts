import { selectedEnvironment } from '@/client/dsh/acceptance'
import test from 'node:test'
import assert from 'node:assert/strict'
import { ticketScope, toggleCases, planBatch } from '@/client/utils/batch'
import type { CaseItem } from '@/types/cases'

const item: CaseItem = {
  path: 'jira/QA-1/CASE-0001.md',
  jira: 'QA-1',
  version: 'v1',
  platforms: ['pc'],
  environments: ['ft'],
  source: '',
  title: '任务',
  category: 'tasks',
  tags: [],
  summary: '',
  body: '## 操作步骤\n\n1. 打开列表\n\n## 预期结果\n\n1. 显示任务\n',
}
const other = { ...item, path: 'jira/QA-10/CASE-0001.md', jira: 'QA-10' }
const linked = { ...item, path: 'regression/tasks/edit/CASE-0001.md' }
const project = {
  root: '/project',
  environments: ['ft', 'pre', 'production'].map((name) => ({
    name,
    origin: 'https://example.com',
    baseURL: 'https://example.com',
    version: 'v2',
  })),
}

test('whole ticket matches exact directory and separates linked regression', () => {
  const items = [other, item, linked]
  assert.deepEqual(ticketScope(items, ' qa-1 '), {
    key: 'QA-1',
    cases: [item],
    linked: [linked],
  })
  assert.equal(ticketScope(items, 'QA-'), undefined)
  assert.equal(ticketScope([linked], 'QA-1'), undefined)
})
test('page selection preserves identical filenames in different folders', () => {
  const first = toggleCases(new Set(), [item], true)
  const both = toggleCases(first, [other, item], true)
  assert.deepEqual([...first], [item.path])
  assert.deepEqual([...toggleCases(both, [item], false)], [other.path])
})
test('batch keeps versions, skips unsupported targets and incomplete steps', () => {
  const rows = planBatch(
    [
      item,
      { ...other, environments: ['pre'] },
      { ...linked, platforms: ['mb'] },
      { ...item, body: '' },
    ],
    project,
    'ft',
    'pc',
  )
  assert.deepEqual(rows[0].task, {
    path: item.path,
    version: 'v1',
    environment: project.environments[0],
    platform: 'pc',
    count: 1,
    title: item.title,
    expected: ['显示任务'],
    actions: ['打开列表'],
  })
  assert.ok(rows.slice(1).every((r) => !r.task && r.reason))
})

test('all eligible environments use the same independent execution plan', () => {
  const environments = [
    'ft',
    'pre',
    'prod',
    'production',
    'live',
    'custom',
  ].map((name) => ({ ...project.environments[0], name }))
  const shared = { ...item, environments: environments.map((e) => e.name) }
  for (const env of environments) {
    const [row] = planBatch(
      [shared],
      { ...project, environments },
      env.name,
      'pc',
    )
    assert.equal(row.task?.environment, env)
    assert.equal(row.reason, undefined)
  }
})

test('auto-select only a sole target and ignore choices outside the current scope', () => {
  const [ft, pre, production] = project.environments
  assert.equal(selectedEnvironment([], ''), undefined)
  assert.equal(selectedEnvironment([pre], ''), pre)
  assert.equal(selectedEnvironment([ft, production], ''), undefined)
  assert.equal(selectedEnvironment([ft, production], 'pre'), undefined)
  assert.equal(selectedEnvironment([ft, production], 'production'), production)
})
