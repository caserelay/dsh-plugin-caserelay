import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { projectCommand } from '@/host/project'
import { cliStatus } from '@/host/dependencies'
import { dependencyStore, DependencyError } from '@/client/dsh/dependencies'
import { needsJira } from '@/client/dsh/generation'
import type { CommandInvocation } from '@/types/dsh/host'

test('按当前会话和工作区加载 Skill，区分未安装、未授权和读取失败', async () => {
  let state = 'ready'
  const agent: CommandInvocation['agent'] = {
    session: { header: { cwd: process.cwd() } },
    ctx: {
      get(key) {
        assert.equal(key, 'skills')
        return {
          async get(name, options) {
            assert.equal(name, 'ego-browser')
            assert.equal(options.scope, agent)
            assert.equal(options.cwd, process.cwd())
            if (state === 'unknown') throw new Error('service down')
            if (state === 'missing') return
            return { invocation: { modelInvocable: state === 'ready' } }
          },
        }
      },
    },
  }
  for (state of ['ready', 'disabled', 'missing', 'unknown']) {
    const result = await projectCommand({ agent, rawInput: ' dependencies ' })
    assert.equal(result.kind, 'success')
    assert.equal(JSON.parse(result.text).skill, state)
  }
})

test('仅检查 PATH 命令文件，浏览器未启动也能通过', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'caserelay cli '))
  t.after(() => rm(dir, { recursive: true, force: true }))
  assert.equal(await cliStatus(dir), 'missing')
  const path = join(
    dir,
    process.platform === 'win32' ? 'ego-browser.exe' : 'ego-browser',
  )
  await writeFile(path, '')
  await chmod(path, 0o755)
  assert.equal(await cliStatus('"' + dir + '"'), 'ready')
  assert.equal(await cliStatus('.'), 'missing')
})

test('依赖缺失时弹出指引，重新检查后需主动发起，检查失败不复用旧结果', async () => {
  let reads = 0
  let reply = '{"skill":"missing","cli":"ready"}'
  const checks = dependencyStore(async () => {
    reads++
    return reply
  })
  await assert.rejects(checks.requireReady(), DependencyError)
  assert.equal(checks.snapshot().dialog, true)
  reply = '{"skill":"ready","cli":"missing"}'
  await assert.rejects(checks.requireReady(), /ego-browser 命令/)
  reply = '{"skill":"ready","cli":"ready"}'
  await Promise.all([checks.refresh(), checks.refresh()])
  assert.equal(reads, 3)
  checks.close()
  await checks.requireReady(true)
  assert.equal(checks.snapshot().dialog, false)
  reply = 'invalid'
  await assert.rejects(checks.requireReady(), /无法确认/)
  assert.equal(checks.snapshot().result?.cli, 'unknown')
})

test('仅访问完整 Jira 工单链接时依赖浏览器，正文和附件可独立生成', () => {
  const issue = {
    key: 'DEMO-1234',
    url: 'https://example.org/browse/DEMO-1234',
  }
  const plain = { text: '正文', files: [] }
  const file = { text: '', files: [new File(['# PRD'], 'prd.md')] }
  assert.equal(needsJira(issue, { text: ' ', files: [] }, false), true)
  for (const material of [plain, file]) {
    assert.equal(needsJira(issue, material, false), false)
    assert.equal(needsJira(issue, material, true), true)
    assert.equal(needsJira({ ...issue, url: '' }, material, true), false)
  }
})
