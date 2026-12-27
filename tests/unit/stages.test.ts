import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readCase } from '@/shared/cases'
import { saveCase } from '@/host/cases'
import {
  initialTarget,
  targetFolder,
  relatedItems,
} from '@/client/utils/caseTarget'
import { generationPrompt, parseProposal } from '@/client/dsh/generation'

const fields = {
  title: '保存标题',
  summary: '保存',
  tags: ['编辑'],
  category: 'tasks',
  body: '\n## 预期结果\n\n状态不变。\n',
}
const jira = 'jira/QA-1'
const reg = 'regression/tasks/edit'
const file = 'CASE-0001.md'
const original = jira + '/' + file
const source =
  "---\ntitle: 保存标题\nplatforms: [mb]\nenvironments: [pre]\ncreatedAt: '2025-06-10'\ncustom: keep\njiraUrl: https://example.org/browse/QA-1\n---\n" +
  fields.body
const change = { folder: reg, fromFolder: jira, file, source, fields }
async function project(t: test.TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'case-stage-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const path = (name: string) => join(root, 'docs/cases', name)
  const read = async (name: string) =>
    readCase(name, await readFile(path(name), 'utf8'))
  await saveCase(root, { folder: jira, fields, source: null })
  await writeFile(path(original), source)
  return { root, path, read }
}

test('default stage, regression directory validation and PRD without Jira', () => {
  assert.equal(targetFolder(initialTarget(), 'QA-1'), jira)
  assert.throws(() => targetFolder(initialTarget(), ''), /Jira/)
  const target = initialTarget(readCase(reg + '/' + file, source))
  assert.equal(targetFolder(target, ''), reg)
  for (const feature of ['', '../outside', '中文', 'bad--key'])
    assert.throws(() => targetFolder({ ...target, feature }, ''))
  assert.throws(() => targetFolder(target, 'bad'))
  const empty = { key: '', url: '' }
  assert.throws(() => generationPrompt('run', empty, '', [], false, reg))
  const prompt = generationPrompt('run', empty, 'PRD', [], false, reg)
  assert.match(prompt, /稳定回归/)
  assert.ok(prompt.includes(reg))
  assert.match(prompt, /不查询外部来源/)
})

test('promotion links both details without editing the source, and keeps custom metadata', async (t) => {
  const { root, read } = await project(t)
  const name = await saveCase(root, { ...change, copy: true })
  const a = await read(original)
  const b = await read(reg + '/' + name)
  assert.equal(a.source, source)
  assert.equal(b.jira, 'QA-1')
  assert.deepEqual(b.platforms, ['mb'])
  assert.deepEqual(b.environments, ['pre'])
  assert.match(b.source, /custom: keep/)
  assert.deepEqual(relatedItems([a, b], a), [b])
  assert.deepEqual(relatedItems([a, b], b), [a])
})

test('moving handles collisions, rewrites only relatedCases and survives a round trip', async (t) => {
  const { root, read, path } = await project(t)
  await saveCase(root, { ...change, copy: true })
  const name = await saveCase(root, change)
  assert.equal(name, 'CASE-0002.md')
  await assert.rejects(readFile(path(original)), { code: 'ENOENT' })
  const linked = reg + '/' + file
  assert.deepEqual((await read(linked)).relatedCases, [reg + '/CASE-0002'])
  const moved = await read(reg + '/' + name)
  assert.equal(moved.createdAt, '2025-06-10')
  assert.equal(moved.jira, 'QA-1')
  assert.equal(moved.jiraUrl, 'https://example.org/browse/QA-1')
  assert.equal(
    await saveCase(root, {
      folder: 'jira/QA-2',
      fromFolder: reg,
      fields,
      file: name,
      source: moved.source,
    }),
    name,
  )
  assert.deepEqual((await read(linked)).relatedCases, ['jira/QA-2/CASE-0002'])
  const restored = await read('jira/QA-2/' + name)
  assert.equal(restored.jira, 'QA-2')
  assert.equal(restored.jiraUrl, undefined)
  assert.equal(restored.body, fields.body)
})

test('moves reject stale sources and invalid paths, new regression cases can omit or specify Jira', async (t) => {
  const { root, read } = await project(t)
  await assert.rejects(
    saveCase(root, { ...change, source: 'stale' }),
    /已被修改/,
  )
  await assert.rejects(
    saveCase(root, { ...change, fromFolder: 'jira/..' }),
    /路径/,
  )
  assert.equal((await read(original)).source, source)
  const first = await saveCase(root, { folder: reg, source: null, fields })
  const second = await saveCase(root, {
    folder: reg,
    source: null,
    fields: { ...fields, jiraId: 'QA-12' },
  })
  assert.equal((await read(reg + '/' + first)).jira, '')
  assert.equal((await read(reg + '/' + second)).jira, 'QA-12')
})

test('regression draft updates only the selected subfolder even when a Jira case has the same filename', async (t) => {
  const { root, read } = await project(t)
  const runId = 'stage-regression'
  const row = {
    title: '新建待办',
    steps: [{ action: '按 Enter', expected: '列表新增一项' }],
  }
  const proposal = parseProposal(
    { runId, cases: [row], questions: [] },
    runId,
    [],
  )
  const name = await saveCase(root, {
    folder: reg,
    source: null,
    fields: proposal.drafts[0].fields,
  })
  assert.equal(name, file)
  const item = await read(reg + '/' + name)
  const update = parseProposal(
    { runId, cases: [{ ...row, title: '更新待办', file }], questions: [] },
    runId,
    [item],
  )
  const draft = update.drafts[0]
  assert.equal(draft.original?.path, item.path)
  await saveCase(root, {
    folder: reg,
    source: item.source,
    file,
    fields: draft.fields,
  })
  assert.equal((await read(item.path)).title, '更新待办')
  assert.equal((await read(original)).source, source)
})
