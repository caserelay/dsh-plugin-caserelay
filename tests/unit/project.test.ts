import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, symlink, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { projectCommand } from '../../src/host/project'

async function workspace(t: TestContext) {
  const cwd = await mkdtemp(join(tmpdir(), 'caserelay-test-'))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  return {
    cwd,
    run: (rawInput: string) =>
      projectCommand({ agent: { session: { header: { cwd } } }, rawInput }),
  }
}
const create =
  'create {"site":"测试项目","baseURL":"https://example.org/demo/#/"}'

test('create once and reopen without overwriting the project', async (t) => {
  const { cwd, run } = await workspace(t)
  assert.equal((await run('open')).text, '尚未创建项目。')
  const results = await Promise.all([run(create), run(create)])
  assert.equal(results.filter((r) => r.kind === 'success').length, 1)
  assert.equal(
    (await run(create.replace('测试项目', '另一个项目'))).kind,
    'error',
  )
  assert.equal((await run('open')).text, '已读取项目，共 1 个环境。')
  assert.equal(
    JSON.parse(await readFile(join(cwd, 'config/env/default.json'), 'utf8'))
      .site,
    '测试项目',
  )
  assert.equal(
    results.find((r) => r.kind === 'success')?.text,
    '已创建测试项目。',
  )
  assert.equal(
    JSON.parse(await readFile(join(cwd, 'config/env/development.json'), 'utf8'))
      .baseURL,
    'https://example.org/demo/#/',
  )
})

test('reject invalid origins and config symlinks', async (t) => {
  const { cwd, run } = await workspace(t)
  assert.equal((await run(create.replace('https:', 'file:'))).kind, 'error')
  assert.equal(
    (await run(create.replace('example.org', 'me:pass@example.org'))).kind,
    'error',
  )
  await symlink(tmpdir(), join(cwd, 'config'), 'junction')
  assert.equal((await run(create)).kind, 'error')
})
