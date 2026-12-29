import { selectedEnvironment } from '@/client/dsh/acceptance'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createGroupLookup, toggleCases, planBatch } from '@/client/utils/batch'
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
  const find = createGroupLookup([linked, other, item], [], 'jira')
  assert.deepEqual(find(' qa-1 '), {
    key: 'QA-1',
    cases: [item],
    linked: [linked],
    incomplete: false,
  })
  assert.equal(find('QA-'), undefined)
  assert.equal(createGroupLookup([linked], [], 'jira')('QA-1'), undefined)
})

test('a group opens the entire ticket across pages and isolates read errors', () => {
  const cases = Array.from({ length: 12 }, (_, i) => ({
    ...item,
    path: 'jira/QA-1/CASE-' + String(i + 1).padStart(4, '0') + '.md',
  }))
  const find = createGroupLookup(
    [other, ...cases],
    [
      'jira/QA-10/CASE-0002.md 无法读取',
      'regression/tasks/edit/CASE-0002.md 无法读取',
    ],
    'jira',
  )
  assert.deepEqual(find('QA-1')?.cases, cases)
  assert.equal(find('QA-1')?.incomplete, false)
  assert.equal(find('QA-10')?.incomplete, true)
})

test('whole regression group uses the exact module and feature across pages', () => {
  const cases = Array.from({ length: 12 }, (_, i) => ({
    ...linked,
    path:
      'regression/tasks/edit/CASE-' + String(i + 1).padStart(4, '0') + '.md',
  }))
  const notes = { ...linked, path: 'regression/notes/edit/CASE-0001.md' }
  const remove = { ...linked, path: 'regression/tasks/remove/CASE-0001.md' }
  const find = createGroupLookup(
    [item, notes, ...cases, remove],
    [
      'jira/QA-1/CASE-0002.md 无法读取',
      'regression/notes/edit/CASE-0002.md 无法读取',
    ],
    'regression',
  )
  assert.deepEqual(find('tasks / edit'), {
    key: 'tasks / edit',
    cases,
    linked: undefined,
    incomplete: false,
  })
  assert.equal(find('notes / edit')?.incomplete, true)
  assert.deepEqual(find('tasks / remove')?.cases, [remove])
  assert.equal(find('QA-1'), undefined)
})

test('page selection preserves identical filenames in different folders', () => {
  const first = toggleCases(new Set(), [item], true)
  const both = toggleCases(first, [other, item], true)
  assert.deepEqual([...first], [item.path])
  assert.deepEqual([...toggleCases(both, [item], false)], [other.path])
})
test('混选时关联回归不继承需求规则，文件损坏时仅跳过该组', () => {
  const rule = { title: '汇率', body: '保留两位小数。' }
  const rows = planBatch(
    [{ ...item, rule }, linked, { ...other, ruleError: '业务规则缺少标题' }],
    project,
    'ft',
    'pc',
  )
  assert.deepEqual(rows[0].task?.rule, rule)
  assert.ok(rows[1].task)
  assert.equal(rows[1].task.rule, undefined)
  assert.equal(rows[2].task, undefined)
  assert.equal(rows[2].reason, '业务规则缺少标题')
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

test('prefer development when available and respect explicit environment choices', () => {
  const [ft, pre, production] = project.environments
  const development = { ...ft, name: 'development' }
  const options = [ft, development, production]
  assert.equal(selectedEnvironment(options, ''), development)
  assert.equal(selectedEnvironment(options, 'ft'), ft)
  assert.equal(selectedEnvironment(options, 'pre'), undefined)
  assert.equal(selectedEnvironment([], ''), undefined)
  assert.equal(selectedEnvironment([pre], ''), pre)
  assert.equal(selectedEnvironment([ft, production], ''), undefined)
  assert.equal(selectedEnvironment([ft, production], 'pre'), undefined)
  assert.equal(selectedEnvironment([ft, production], 'production'), production)
})
