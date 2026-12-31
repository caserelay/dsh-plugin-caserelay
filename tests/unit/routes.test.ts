import test from 'node:test'
import assert from 'node:assert/strict'
import { matchPath } from 'react-router'
import {
  caseListPage,
  paths,
  projectHome,
  matchPage,
  detailRoute,
  editRoute,
} from '@/client/router/routes'

test('项目首页指向任务中心，全部用例仍有独立入口', () => {
  assert.equal(matchPage(projectHome).page, 'tasks')
  assert.equal(matchPage(paths.cases).page, 'cases')
})

test('detail and edit routes preserve the entire case path', () => {
  for (const path of [
    'jira/A-12/CASE-0001.md',
    'regression/tasks/edit/CASE-0001.md',
  ]) {
    assert.equal(matchPath(paths.detail, detailRoute(path))?.params['*'], path)
    assert.equal(matchPath(paths.edit, editRoute(path))?.params['*'], path)
    assert.equal(matchPath(paths.edit, detailRoute(path)), null)
    assert.deepEqual(matchPage(editRoute(path, true)), {
      page: 'promote',
      casePath: path,
    })
  }
})
test('全部用例与两个阶段有各自的列表入口，详情和编辑页不改变来源列表', () => {
  assert.equal(caseListPage(matchPage('/cases').page), 'cases')
  assert.equal(caseListPage(matchPage('/cases/jira').page), 'jira')
  assert.equal(caseListPage(matchPage('/cases/regression').page), 'regression')
  assert.equal(
    caseListPage(matchPage(detailRoute('jira/QA-1/CASE-0001.md')).page),
    undefined,
  )
  assert.equal(caseListPage('edit'), undefined)
  assert.equal(caseListPage('batch'), undefined)
})

test('list, new draft and batch routes are distinct from case paths', () => {
  for (const path of ['/cases', '/cases/new', '/cases/batch']) {
    assert.equal(matchPath(paths.detail, path), null)
    assert.equal(matchPath(paths.edit, path), null)
  }
})

test('matches project pages and resolves nested case paths', () => {
  for (const [id, path] of Object.entries(paths)) {
    if (!path.endsWith('*')) assert.equal(matchPage(path).page, id)
  }
  const path = 'regression/tasks/workflow/CASE-0028.md'
  assert.deepEqual(matchPage(detailRoute(path)), {
    page: 'detail',
    casePath: path,
  })
  assert.deepEqual(matchPage(editRoute(path)), { page: 'edit', casePath: path })
  assert.equal(matchPage('/missing').page, undefined)
})
