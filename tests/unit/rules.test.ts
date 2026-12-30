import { saveCase } from '@/host/cases'
import { readCase } from '@/shared/cases'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { caseStore } from '@/client/dsh/cases'
import { prepareDemo } from '@/host/demo'
import { projectCommand } from '@/host/project'
import { demoFolder } from '@/shared/demo'
import type { ClientContext } from '@/types/dsh/client'
import { loadRule, saveRule } from '@/host/rules'
import { saveJob } from '@/host/jobs'
import { readRule, rulePath, serializeRule } from '@/shared/rules'
import { planJob, sameTarget } from '@/client/tasks/queue'
import { jobTask } from '@/shared/jobs'

const rule = { title: '换算规则', body: '## 金额\n\n使用下单汇率。' }

test('插件按引用读取示例规则，同组只读一次，保存后重新加载', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-demo-rules-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await prepareDemo(root)
  const cwd = join(root, demoFolder)
  const reads: string[] = []
  const workspaceFiles = {
    async list(_: string, { path }: { path: string }) {
      const files = await readdir(path, { withFileTypes: true })
      const entries = files.map((file) => ({
        name: file.name,
        type: file.isDirectory() ? 'directory' : 'file',
      }))
      return {
        ok: true,
        value: { path: relative(cwd, path).replaceAll('\\', '/'), entries },
      }
    },
    async readBytes(_: string, { path }: { path: string }) {
      reads.push(relative(cwd, path).replaceAll('\\', '/'))
      try {
        return {
          ok: true,
          value: {
            absolutePath: path,
            eof: true,
            data: await readFile(path),
            version: 'v1',
          },
        }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
        return { ok: false, error: { code: 'workspace-file/not-found' } }
      }
    },
  }
  const commands = {
    async execute(_: string, command: string) {
      assert.ok(command.startsWith('/caserelay save-rule '))
      const result = await projectCommand({
        agent: { session: { header: { cwd } } },
        rawInput: command.slice('/caserelay '.length),
      })
      return { ok: true, value: { result } }
    },
  }
  const ctx = {
    sessions: { list: { getSnapshot: () => ({ byId: { test: { cwd } } }) } },
    remote: { workspaceFiles, commands },
  } as unknown as ClientContext
  const store = caseStore(ctx, 'test', () => 'test')
  const { items, errors, library } = await store.load()
  assert.deepEqual(errors, [])
  const group = 'jira/JJSTD-12345'
  const cases = items.filter((i) => i.path.startsWith(group + '/'))
  assert.equal(cases.length, 2)
  assert.equal(
    reads.filter((file) => file === rulePath('tasks/RULE-0001')).length,
    1,
  )
  assert.ok(cases.every((i) => i.resolvedRules?.['tasks/RULE-0001']))
  assert.ok(
    items.some(
      (i) =>
        i.path.startsWith('regression/tasks/remove/') &&
        i.resolvedRules?.['tasks/RULE-0002'],
    ),
  )
  assert.ok(
    items.some(
      (i) =>
        i.path.startsWith('regression/tasks/edit/') &&
        !i.resolvedRules &&
        !i.ruleError,
    ),
  )
  const { key, source } = library[0]
  await store.saveRule({ key, previous: source, group: 'tasks', rule })
  assert.deepEqual(
    (await store.load(group)).items[1].resolvedRules?.[key],
    rule,
  )
  const previous = (await store.load()).library[0].source
  await assert.rejects(
    store.saveRule({ group: 'tasks', key, previous, rule: null }),
    /引用/,
  )
  await store.saveRule({ group: '金额', key, previous, rule })
  const moved = await store.load()
  assert.equal(
    moved.items.filter((i) => i.resolvedRules?.['金额/RULE-0001']).length,
    2,
  )
  assert.ok(!moved.items.some((i) => i.ruleError))
})

test('只接受分组和编号组成的规则路径，编辑时保留其他元数据', () => {
  assert.equal(rulePath('orders/RULE-0001'), 'docs/rules/orders/RULE-0001.md')
  for (const folder of [
    '../temp',
    'aux/RULE-0001',
    'demo/RULE-0000',
    'demo/RULE-0001.md',
    'demo/RULE-1',
    'jira/TEST-1/foo',
    'regression/cart',
    'regression/cart/..',
  ])
    assert.throws(() => rulePath(folder))
  const src = serializeRule(
    rule,
    '---\r\ntitle: old\r\ncustom: true\r\n---\r\nold',
  )
  assert.match(src, /custom: true\r\n/)
  assert.deepEqual(readRule(src), {
    ...rule,
    body: rule.body.replaceAll('\n', '\r\n'),
  })
  for (const bad of [
    '正文',
    '---\ntitle: 1\n---\n正文',
    '---\ntitle: 规则\n---\n',
  ])
    assert.throws(() => readRule(bad))
})

test('规则新增、并发修改检查、任务快照和清空', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caserelay-rules-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const folder = 'jira/TEST-1'
  const path = folder + '/CASE-0001.md'
  const task = {
    path,
    title: '换算',
    count: 1,
    version: 'v1',
    platform: 'pc',
    actions: ['提交'],
    expected: ['显示金额'],
    environment: {
      name: 'ft',
      version: 'v1',
      origin: 'https://example.org',
      baseURL: 'https://example.org',
    },
  }
  const entry = { path, title: task.title, task }
  const group = 'pricing',
    key = group + '/RULE-0001'
  assert.equal(await loadRule(root, key), undefined)
  assert.deepEqual(
    await Promise.all(
      [group, group, 'other'].map((group) =>
        saveRule(root, { group, previous: null, rule }),
      ),
    ),
    [key, 'pricing/RULE-0002', 'other/RULE-0001'],
  )
  assert.deepEqual(await loadRule(root, key), rule)
  const job = planJob('验收', 'single', [
    { ...entry, task: { ...task, rules: { [key]: rule } } },
  ])
  await saveJob(root, job)
  const file = join(root, rulePath(key))
  const previous = await readFile(file, 'utf8')
  const updated = { ...rule, body: '使用支付时汇率。' }
  await saveRule(root, { key, group, previous, rule: updated })
  await assert.rejects(
    saveRule(root, { key, group, previous, rule: null }),
    /已变化/,
  )
  assert.equal(
    sameTarget(
      { ...task, rules: { [key]: rule } },
      { ...task, rules: { [key]: updated } },
    ),
    false,
  )
  await assert.rejects(
    saveJob(root, { ...job, revision: 2, rules: { [key]: updated } }),
    /其他窗口/,
  )
  await saveJob(root, { ...job, revision: 2 })
  await saveRule(root, {
    group,
    key,
    previous: await readFile(file, 'utf8'),
    rule: null,
  })
  assert.equal(await loadRule(root, key), undefined)
  assert.deepEqual(jobTask(job, job.rows[0].task!).rules?.[key], rule)
  await assert.rejects(
    saveJob(
      root,
      planJob('过期', 'single', [
        { ...entry, task: { ...task, rules: { [key]: rule } } },
      ]),
    ),
    /已变化/,
  )
})
test('保存用例需要有效引用，编辑时可清空，跨阶段换组同步更新', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'cr-case-rules-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const fields = {
    title: '汇率',
    summary: '',
    body: '## 测试目标\n\n核对换算',
    category: '',
    tags: [],
  }
  const folder = 'jira/TEST-1',
    key = 'pricing/RULE-0001'
  for (const rules of [[key], [key, key], ['../RULE-0001']]) {
    await assert.rejects(
      saveCase(root, { folder, source: null, fields: { ...fields, rules } }),
      /规则|rules/,
    )
  }
  await saveRule(root, { group: 'pricing', previous: null, rule })
  const groups = [folder, 'regression/cart/price']
  for (const name of groups)
    await saveCase(root, {
      folder: name,
      source: null,
      fields: { ...fields, rules: [key] },
    })
  const target = await saveRule(root, {
    key,
    group: 'cart',
    previous: await readFile(join(root, rulePath(key)), 'utf8'),
    rule,
  })
  for (const name of groups) {
    const path = name + '/CASE-0001.md'
    const file = join(root, 'docs/cases', path)
    const source = await readFile(file, 'utf8')
    assert.deepEqual(readCase(path, source).rules, [target])
    await saveCase(root, {
      folder: name,
      file: 'CASE-0001.md',
      source,
      fields: { ...fields, rules: [] },
    })
    assert.doesNotMatch(await readFile(file, 'utf8'), /^rules:/m)
  }
})
