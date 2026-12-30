import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, readFile, writeFile, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readCase, serializeCase } from '@/shared/cases'
import { saveCase } from '@/host/cases'

const fields = {
  title: '编辑',
  summary: '保存',
  tags: ['编辑'],
  category: 'tasks',
  body: '\n## 预期结果\n\n状态不变。\n',
}
test('Jira scope comes from the directory and regression uses the associated ticket', () => {
  const source =
    '---\r\ntitle: 示例\r\njiraId: QA-22\r\ncustom: {owner: team}\r\nplatforms: [mb]\r\n---\r\n\r\n## 预期结果\r\n'
  const path = 'regression/tasks/edit/CASE-0001.md'
  const item = readCase(path, source)
  assert.equal(item.jira, 'QA-22')
  assert.equal(item.category, 'tasks')
  assert.equal(readCase('jira/QA-33/CASE-0001.md', source).jira, 'QA-33')
  const updated = serializeCase(path, source, { ...item, title: '新标题' })
  assert.match(updated, /owner: team/)
  assert.match(updated, /mb/)
  assert.equal(readCase(path, updated).body, item.body)
})
test('multiline summaries survive creating and editing a case', () => {
  const path = 'jira/QA-1/CASE-0001.md'
  const summary = '修改标题后保存。\n刷新页面，核对标题。'
  const created = serializeCase(path, null, { ...fields, summary })
  assert.equal(readCase(path, created).summary, summary)
  const updated = summary + '\n\n确认状态未改变。'
  const edited = serializeCase(path, created, { ...fields, summary: updated })
  assert.equal(readCase(path, edited).summary, updated)
  assert.equal(readCase(path, edited).body, fields.body)
})
test('issues allocate independently, concurrent saves and external edits do not overwrite', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'cases-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const create = (folder: string) =>
    saveCase(root, { folder, fields, source: null })
  const folder = 'jira/QA-1'
  const names = await Promise.all([create(folder), create(folder)])
  assert.deepEqual(names.sort(), ['CASE-0001.md', 'CASE-0002.md'])
  const file = await create('jira/QA-2')
  assert.equal(file, names[0])
  const path = join(root, 'docs/cases', folder, file)
  const source = await readFile(path, 'utf8')
  const edit = { folder, file, source, fields: { ...fields, title: '已改' } }
  await saveCase(root, edit)
  assert.equal(
    readCase(folder + '/' + file, await readFile(path, 'utf8')).title,
    '已改',
  )
  await writeFile(path, 'outside edit')
  await assert.rejects(saveCase(root, edit), /已被修改/)
  assert.equal(await readFile(path, 'utf8'), 'outside edit')
  await assert.rejects(create('jira/../QA-2'), /路径/)
  await symlink(root, join(root, 'docs/cases/jira/QA-3'), 'junction')
  await assert.rejects(create('jira/QA-3'), /真实目录/)
})

test('create and edit platforms without resetting them on unrelated updates', () => {
  const path = 'jira/QA-1/CASE-0001.md'
  const initial = serializeCase(path, null, fields)
  assert.deepEqual(readCase(path, initial).platforms, ['pc'])
  const mobile = serializeCase(path, null, { ...fields, platforms: ['mb'] })
  assert.deepEqual(
    readCase(path, serializeCase(path, mobile, fields)).platforms,
    ['mb'],
  )
  const both = serializeCase(path, mobile, {
    ...fields,
    platforms: ['pc', 'mb'],
  })
  assert.deepEqual(readCase(path, both).platforms, ['pc', 'mb'])
  for (const platforms of [[], ['other']])
    assert.throws(() => serializeCase(path, initial, { ...fields, platforms }))
})

test('read optional catalog dates and HTTP Jira links without changing the source', () => {
  const path = 'jira/QA-1/CASE-0001.md'
  const parse = (fields: string) =>
    readCase(path, '---\ntitle: Example\n' + fields + '\n---\n')
  const item = parse(
    "createdAt: '2026-12-24'\nlastUpdated: 2026-12-25T02:03:04Z\njiraUrl: https://jira.example.com/browse/QA-1",
  )
  assert.equal(item.createdAt, '2026-12-24')
  assert.equal(item.lastUpdated, Date.UTC(2026, 11, 25, 2, 3, 4))
  assert.equal(item.jiraUrl, 'https://jira.example.com/browse/QA-1')
  const invalid = parse(
    'createdAt: 2026-02-30\nlastUpdated: false\njiraUrl: javascript:alert(1)',
  )
  assert.equal(invalid.createdAt, undefined)
  assert.equal(invalid.lastUpdated, undefined)
  assert.equal(invalid.jiraUrl, undefined)
})

test('新建用例按 Hub 示例排列元数据，数组用行内格式', () => {
  const source = serializeCase('jira/DEMO-1/CASE-0001.md', null, {
    ...fields,
    rules: ['tasks/RULE-0001'],
  })
  assert.match(
    source,
    /^---\ntitle: 编辑\nsummary: 保存\nplatforms: \[pc\]\ncategory: tasks\ntags: \[编辑\]\ncreatedAt: '\d{4}-\d\d-\d\d'\nrules: \[tasks\/RULE-0001\]\n---\n\n## /,
  )
  const changed = serializeCase('jira/DEMO-1/CASE-0001.md', source, {
    ...fields,
    tags: ['已有', '新增'],
    platforms: ['pc', 'mb'],
  })
  assert.match(changed, /platforms: \[pc, mb\]/)
  assert.match(changed, /tags: \[已有, 新增\]/)
})
