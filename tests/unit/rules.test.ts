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

test('插件按目录读取示例规则，同组只读一次，保存后重新加载', async (t) => {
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
  const { items, errors } = await store.load()
  assert.deepEqual(errors, [])
  const group = 'jira/JJSTD-12345'
  const cases = items.filter((i) => i.path.startsWith(group + '/'))
  assert.equal(cases.length, 2)
  assert.equal(reads.filter((file) => file === rulePath(group)).length, 1)
  assert.ok(cases.every((i) => i.rule && i.rule === cases[0].rule))
  assert.ok(
    items.some((i) => i.path.startsWith('regression/tasks/remove/') && i.rule),
  )
  assert.ok(
    items.some(
      (i) =>
        i.path.startsWith('regression/tasks/edit/') && !i.rule && !i.ruleError,
    ),
  )
  await store.saveRule(cases[0], rule)
  assert.deepEqual((await store.load(group)).items[1].rule, rule)
})

test('规则只匹配合法需求和回归目录，编辑时保留其他元数据', () => {
  assert.equal(rulePath('jira/TEST-1'), 'docs/rules/jira/TEST-1.md')
  assert.equal(
    rulePath('regression/cart/view'),
    'docs/rules/regression/cart/view.md',
  )
  for (const folder of [
    '../temp',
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
  assert.equal(await loadRule(root, folder), undefined)
  await saveRule(root, { folder, previous: null, rule })
  assert.deepEqual(await loadRule(root, folder), rule)
  await assert.rejects(
    saveRule(root, { folder, previous: null, rule }),
    /已变化/,
  )
  await assert.rejects(
    saveJob(root, planJob('验收', 'single', [entry])),
    /已变化/,
  )
  const job = planJob('验收', 'single', [{ ...entry, task: { ...task, rule } }])
  await saveJob(root, job)
  const file = join(root, rulePath(folder))
  const previous = await readFile(file, 'utf8')
  const updated = { ...rule, body: '使用支付时汇率。' }
  await saveRule(root, { folder, previous, rule: updated })
  await assert.rejects(
    saveRule(root, { folder, previous, rule: null }),
    /已变化/,
  )
  assert.equal(sameTarget({ ...task, rule }, { ...task, rule: updated }), false)
  await assert.rejects(
    saveJob(root, { ...job, revision: 2, rules: { [folder]: updated } }),
    /其他窗口/,
  )
  await saveJob(root, { ...job, revision: 2 })
  await saveRule(root, {
    folder,
    previous: await readFile(file, 'utf8'),
    rule: null,
  })
  assert.equal(await loadRule(root, folder), undefined)
  assert.deepEqual(jobTask(job, job.rows[0].task!).rule, rule)
})
