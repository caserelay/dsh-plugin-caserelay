import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdtemp,
  readFile,
  readdir,
  mkdir,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readCase } from '@/shared/cases'
import { parseSteps, complete } from '@/shared/steps'
import { demoFolder } from '@/shared/demo'

test('published Host contains working TodoMVC cases and preserves edits on replay', async (t) => {
  const host: typeof import('@/host/index') = await import(
    new URL('../../dist/host.js', import.meta.url).href
  )
  const cwd = await mkdtemp(join(tmpdir(), 'case-welcome-'))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  const demo = () =>
    host.projectCommand({
      rawInput: 'demo',
      agent: { session: { header: { cwd } } },
    })
  const root = join(cwd, demoFolder)
  const cases = join(root, 'docs/cases')
  assert.equal((await demo()).kind, 'success')
  const files = (await readdir(cases, { recursive: true })).filter((p) =>
    p.endsWith('.md'),
  )
  assert.equal(files.length, 21)
  for (const path of files) {
    const item = readCase(
      path.replaceAll('\\', '/'),
      await readFile(join(cases, path), 'utf8'),
    )
    const outline = parseSteps(item.body)
    assert.ok(outline && complete(outline.steps), path)
  }
  for (const name of ['ft', 'development', 'pre']) {
    const data = JSON.parse(
      await readFile(join(root, 'config/env', name + '.json'), 'utf8'),
    )
    assert.equal(data.baseURL, 'https://demo.playwright.dev/todomvc/#/')
  }
  const file = join(cases, files[0])
  await writeFile(file, '已修改')
  assert.equal((await demo()).kind, 'success')
  assert.equal(await readFile(file, 'utf8'), '已修改')
  const other = join(cwd, 'other')
  await mkdir(join(other, demoFolder), { recursive: true })
  const result = await host.projectCommand({
    rawInput: 'demo',
    agent: { session: { header: { cwd: other } } },
  })
  assert.equal(result.kind, 'error')
  assert.deepEqual(await readdir(join(other, demoFolder)), [])
})
