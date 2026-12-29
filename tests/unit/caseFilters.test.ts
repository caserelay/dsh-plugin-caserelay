import assert from 'node:assert/strict'
import test from 'node:test'
import {
  catalogCases,
  caseOptions,
  filterCases,
  groupByDirectory,
  newestFirst,
} from '@/client/utils/caseFilters'
import { appendTags } from '@/client/utils/caseTags'
import type { CaseFilters, CaseItem } from '@/types/cases'

const edit: CaseItem = {
  path: 'jira/QA-1/CASE-0001.md',
  jira: 'QA-1',
  category: 'tasks',
  tags: ['编辑', '冒烟'],
  platforms: ['pc'],
  title: '修改待办',
  summary: '',
  environments: [],
  body: '',
  source: '',
}
const remove = {
  ...edit,
  path: 'jira/QA-1/CASE-0002.md',
  category: 'list',
  tags: ['删除'],
  platforms: ['mb'],
}
const create = {
  ...edit,
  path: 'regression/tasks/create/CASE-0003.md',
  tags: ['新增'],
}
const other = {
  ...edit,
  path: 'jira/QA-1/CASE-0004.md',
  category: 'archive',
  tags: ['删除'],
}
const cases = [edit, remove, create, other]
const empty: CaseFilters = {
  query: '',
  platforms: [],
  stages: [],
  categories: [],
  tags: [],
}

test('编辑器从两个测试阶段汇总已有分类和标签，忽略空值和重复项', () => {
  const { categoryOptions, tagOptions } = caseOptions([
    edit,
    remove,
    { ...create, category: 'TodoMVC', tags: ['新增', '冒烟', 'PC', ''] },
    { ...other, category: '', tags: ['PC'] },
  ])
  assert.deepEqual(
    new Set(categoryOptions.map((v) => v.id)),
    new Set(['tasks', 'list', 'TodoMVC']),
  )
  assert.equal(tagOptions.length, 5)
  assert.deepEqual(
    new Set(tagOptions.map((v) => v.label)),
    new Set(['编辑', '删除', '新增', '冒烟', 'PC']),
  )
  assert.deepEqual(caseOptions([]), { categoryOptions: [], tagOptions: [] })
})

test('新标签支持中英文逗号，按录入顺序去重，保留已有标签中的逗号', () => {
  const selected = ['PC', '创建,编辑']
  assert.deepEqual(appendTags(selected, ' 新增，PC, ,编辑，新增， '), [
    'PC',
    '创建,编辑',
    '新增',
    '编辑',
  ])
  assert.deepEqual(appendTags(selected, '  '), selected)
  assert.deepEqual(appendTags([], ' TodoMVC '), ['TodoMVC'])
})

test('match any selected category and any selected tag without duplicate rows', () => {
  const filters = {
    ...empty,
    categories: ['tasks', 'list'],
    tags: ['编辑', '冒烟', '删除'],
  }
  assert.deepEqual(filterCases(cases, filters).matches, [edit, remove])
  assert.deepEqual(filterCases(cases, { ...filters, tags: [] }).matches, [
    edit,
    remove,
    create,
  ])
  assert.deepEqual(filterCases(cases, { ...filters, categories: [] }).matches, [
    edit,
    remove,
    other,
  ])
  assert.deepEqual(filterCases(cases, empty).matches, cases)
})

test('combine search, stage and platform with categories and tags', () => {
  const filters = {
    ...empty,
    query: 'qa-1',
    stages: ['jira'],
    platforms: ['pc'],
    categories: ['tasks', 'list'],
    tags: ['编辑', '删除'],
  }
  const result = filterCases(cases, filters)
  assert.deepEqual(result.matches, [edit])
  assert.deepEqual(
    filterCases(cases, { ...filters, query: 'qa-2' }).matches,
    [],
  )
  assert.deepEqual(
    filterCases(cases, { ...filters, stages: ['regression'] }).matches,
    [],
  )
})

test('scope menu options to the platform and keep selected values available to deselect', () => {
  const filters = {
    ...empty,
    platforms: ['mb'],
    categories: ['tasks'],
    tags: ['编辑'],
  }
  const result = filterCases(cases, filters)
  assert.deepEqual(result.matches, [])
  assert.deepEqual(
    result.categoryOptions.map(({ id }) => id),
    ['list', 'tasks'],
  )
  assert.deepEqual(
    new Set(result.tagOptions.map(({ id }) => id)),
    new Set(['编辑', '删除']),
  )
  assert.deepEqual(
    filterCases(cases, { ...empty, platforms: ['mb'] }).matches,
    [remove],
  )
})

test('阶段列表将同一需求的用例排在一起，筛选选项只来自当前阶段', () => {
  const second = {
    ...edit,
    path: 'jira/QA-2/CASE-0003.md',
    jira: 'QA-2',
  }
  const input = [...cases, second]
  const jira = catalogCases(input, 'jira')
  assert.deepEqual(jira, [other, remove, edit, second])
  assert.deepEqual([...groupByDirectory(jira).keys()], ['QA-1', 'QA-2'])
  const result = filterCases(jira, { ...empty, query: 'QA-2' })
  assert.deepEqual(result.matches, [second])
  assert.ok(!result.tagOptions.some(({ id }) => id === '新增'))
  assert.deepEqual(catalogCases(input, 'regression'), [create])
  assert.deepEqual(catalogCases(input), [...input].sort(newestFirst))
  assert.deepEqual(input, [...cases, second])
})

test('回归分组使用完整模块和子功能，跨页保持组内顺序', () => {
  const more = { ...create, path: 'regression/tasks/create/CASE-0001.md' }
  const sameName = { ...create, path: 'regression/notes/create/CASE-0002.md' }
  const rows = catalogCases([sameName, more, create, edit], 'regression')
  assert.deepEqual(
    [...groupByDirectory(rows)],
    [
      ['tasks / create', [create, more]],
      ['notes / create', [sameName]],
    ],
  )
  assert.deepEqual(
    filterCases(rows, { ...empty, query: 'case-0001' }).matches,
    [more],
  )
  assert.deepEqual(catalogCases([edit], 'regression'), [])
})

test('catalog puts recently created cases first, then descending numeric IDs', () => {
  const earlier = { ...edit, createdAt: '2026-01-01' }
  const later = { ...remove, createdAt: '2026-01-02' }
  const high = { ...later, path: 'regression/tasks/edit/CASE-10000.md' }
  const low = { ...later, path: 'regression/tasks/edit/CASE-9999.md' }
  assert.deepEqual([earlier, other, low, later, high].sort(newestFirst), [
    high,
    low,
    later,
    earlier,
    other,
  ])
})
