import assert from 'node:assert/strict'
import test from 'node:test'
import { filterCases, newestFirst } from '@/client/utils/caseFilters'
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
