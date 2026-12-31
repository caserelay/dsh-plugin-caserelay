import { renderNotice } from '@/shared/messages'
import { selectedEnvironment } from '@/client/dsh/acceptance'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createGroupLookup,
  formatBatchTitle,
  toggleCases,
  planBatch,
  planByPlatform,
} from '@/client/utils/batch'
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

test('任务与报告卡片统一整单、整组标题，保留复测前缀和业务名称', () => {
  for (const prefix of ['', '复测 · ']) {
    assert.equal(
      formatBatchTitle(prefix + '执行整单 QA-1'),
      prefix + '整单执行 QA-1',
    )
    assert.equal(
      formatBatchTitle(prefix + '执行整组 tasks / edit'),
      prefix + '整组执行 tasks / edit',
    )
  }
  for (const title of [
    '整单执行 QA-1',
    '整组执行 tasks / edit',
    '批量执行',
    '执行整组操作',
  ]) {
    assert.equal(formatBatchTitle(title), title)
  }
})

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
    [
      { ...item, resolvedRules: { 'money/RULE-0001': rule } },
      linked,
      { ...other, ruleError: '业务规则缺少标题' },
    ],
    project,
    'ft',
    'pc',
  )
  assert.deepEqual(rows[0].task?.rules?.['money/RULE-0001'], rule)
  assert.ok(rows[1].task)
  assert.equal(rows[1].task.rules, undefined)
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
test('双端清单按所选环境分开，同一用例每个适用平台只出现一次', () => {
  const shared = {
    ...item,
    platforms: ['pc', 'mb'],
    environments: ['ft', 'pre'],
  }
  const mobile = { ...other, platforms: ['mb'] }
  const any = { ...linked, platforms: [] }
  const pc = { ...item, path: 'jira/QA-1/CASE-0003.md' }
  const items = [shared, mobile, any, pc]
  const [desktop, phone] = planByPlatform(items, project, 'ft', 'both')
  assert.deepEqual(
    desktop.ready.map((t) => t.path),
    [shared.path, any.path, pc.path],
  )
  assert.deepEqual(
    phone.ready.map((t) => t.path),
    [shared.path, mobile.path, any.path],
  )
  for (const plan of [desktop, phone]) {
    assert.equal(plan.rows.length, 3)
    assert.ok(
      plan.ready.every(
        (task) =>
          task.environment.name === 'ft' && task.platform === plan.platform,
      ),
    )
  }
  const pre = planByPlatform(items, project, 'pre', 'both')
  assert.deepEqual(
    pre.map((p) => p.ready.map((t) => t.platform)),
    [['pc'], ['mb']],
  )
  assert.ok(pre.every((p) => p.ready[0].environment.name === 'pre'))
  assert.ok(
    pre.every((p) => renderNotice(p.rows[1].reason!) === '不适用该环境'),
  )
  assert.equal(planByPlatform(items, project, 'ft', 'pc').length, 1)
})

test('批量追加按路径去重，各条用例保留自己的默认规则', () => {
  const a = 'tasks/RULE-0001',
    b = 'pricing/RULE-0001'
  const rule = { title: '计数', body: '按未完成项统计' }
  const common = { title: '金额', body: '四舍五入' }
  const defaults = { [a]: rule }
  const rows = planBatch(
    [{ ...item, resolvedRules: defaults }, linked],
    project,
    'ft',
    'pc',
    { [b]: common, [a]: rule },
  )
  assert.deepEqual(Object.keys(rows[0].task!.rules!), [a, b])
  assert.deepEqual(Object.keys(rows[1].task!.rules!), [b, a])
  assert.deepEqual(Object.keys(defaults), [a])
})
