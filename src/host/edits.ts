import { MessageError } from '@/shared/messages'
import {
  lstat,
  readFile,
  readdir,
  rename,
  writeFile,
  unlink,
} from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { caseFile, redirectReference, jiraPattern, slug } from '@/shared/cases'
// Serialize moves and edits together so a concurrent save cannot restore an old reference.
const pending = new Map<string, Promise<void>>()
export async function withProjectWrite<T>(
  root: string,
  write: () => Promise<T>,
) {
  const previous = pending.get(root)
  const result = (previous ?? Promise.resolve()).then(write)
  const done = result.then(
    () => {},
    () => {},
  )
  pending.set(root, done)
  try {
    return await result
  } finally {
    if (pending.get(root) === done) pending.delete(root)
  }
}

export async function check(path: string, source: string, casePath?: string) {
  const info = await lstat(path)
  if (!info.isFile()) throw new MessageError('error.caseFile')
  if ((await readFile(path, 'utf8')) !== source)
    throw casePath
      ? new MessageError('error.caseChanged', { value: casePath })
      : new MessageError('error.editConflict')
  return info.mode
}

export async function replace(path: string, source: string, content: string) {
  const temp = path + '.' + randomUUID() + '.tmp'
  const mode = await check(path, source)
  await writeFile(temp, content, { flag: 'wx', mode })
  try {
    await check(path, source)
    await rename(temp, path)
  } finally {
    await unlink(temp).catch((e) => {
      if (e.code !== 'ENOENT') throw e
    })
  }
}

async function* files(dir: string, levels: RegExp[]): AsyncGenerator<string> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (levels.length && entry.isDirectory() && levels[0].test(entry.name))
      yield* files(path, levels.slice(1))
    else if (!levels.length && entry.isFile() && caseFile.test(entry.name))
      yield path
  }
}

export async function references(
  root: string,
  field: 'rules' | 'relatedCases',
  oldKey: string | ReadonlySet<string>,
  newKey: string,
) {
  const base = join(root, 'docs/cases')
  const keys = typeof oldKey === 'string' ? new Set([oldKey]) : oldKey
  const excluded =
    field === 'relatedCases'
      ? new Set([...keys].map((key) => join(base, key + '.md')))
      : undefined
  const edits: { path: string; before: string; after: string }[] = []
  for (const path of [join(root, 'docs'), base]) {
    const info = await lstat(path).catch((e) => {
      if (e.code !== 'ENOENT') throw e
    })
    if (!info) return edits
    if (!info.isDirectory()) throw new MessageError('error.realFolder')
  }
  for (const [stage, levels] of [
    ['jira', [jiraPattern]],
    ['regression', [slug, slug]],
  ] as const) {
    const dir = join(base, stage)
    const info = await lstat(dir).catch((e) => {
      if (e.code !== 'ENOENT') throw e
    })
    if (!info) continue
    if (!info.isDirectory()) throw new MessageError('error.realFolder')
    for await (const path of files(dir, [...levels])) {
      if (excluded?.has(path)) continue
      const before = await readFile(path, 'utf8')
      const after = redirectReference(before, keys, newKey, field)
      if (before !== after) edits.push({ path, before, after })
    }
  }
  return edits
}

// 先在原目录暂存待删除文件，关联文件更新失败时可以一起还原。
export async function removeFiles(
  files: { path: string; source?: string }[],
  edits: Awaited<ReturnType<typeof references>>,
) {
  const staged: { path: string; temp: string }[] = []
  let written = 0
  try {
    for (const { path, source } of files) {
      if (
        !(await lstat(path)).isFile() ||
        (source !== undefined && (await readFile(path, 'utf8')) !== source)
      )
        throw new MessageError('error.fileChanged')
      const temp = path + '.' + randomUUID() + '.tmp'
      await rename(path, temp)
      staged.push({ path, temp })
    }
    for (const { path, before, after } of edits) {
      await replace(path, before, after)
      written++
    }
  } catch (error) {
    for (const { path, temp } of staged.reverse()) await rename(temp, path)
    for (const { path, before, after } of edits.slice(0, written).reverse())
      await replace(path, after, before)
    throw error
  }
  for (const { temp } of staged) await unlink(temp)
}

export async function move(
  from: string,
  to: string,
  source: string,
  content: string,
  edits: Awaited<ReturnType<typeof references>>,
) {
  const mode = await check(from, source)
  await writeFile(to, content, { flag: 'wx', mode })
  let written = 0
  try {
    for (const { path, before, after } of edits) {
      await replace(path, before, after)
      written++
    }
    await check(from, source)
    await check(to, content)
    await unlink(from)
  } catch (error) {
    // Never remove the destination if a changed reference still needs it.
    for (const { path, before, after } of edits.slice(0, written).reverse())
      await replace(path, after, before)
    await check(to, content)
    await unlink(to)
    throw error
  }
}
