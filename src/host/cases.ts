import {
  lstat,
  mkdir,
  readFile,
  readdir,
  rename,
  writeFile,
  unlink,
} from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import {
  validFolder,
  caseFile,
  serializeCase,
  redirectReference,
  jiraPattern,
  slug,
  readCase,
} from '@/shared/cases'
import type { SaveCaseRequest } from '@/types/cases'

// Serialize moves and edits together so a concurrent save cannot restore an old reference.
const pending = new Map<string, Promise<void>>()
export async function saveCase(root: string, request: SaveCaseRequest) {
  const previous = pending.get(root)
  const result = (previous ?? Promise.resolve()).then(() => save(root, request))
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

async function directory(root: string, folder: string, create: boolean) {
  let dir = root
  for (const part of ['docs', 'cases', ...folder.split('/')]) {
    dir = join(dir, part)
    if (create)
      await mkdir(dir).catch((e) => {
        if (e.code !== 'EEXIST') throw e
      })
    if (!(await lstat(dir)).isDirectory())
      throw new Error('请使用工作区内的真实目录。')
  }
  return dir
}

async function check(path: string, source: string) {
  const info = await lstat(path)
  if (!info.isFile()) throw new Error('用例文件无效。')
  if ((await readFile(path, 'utf8')) !== source)
    throw new Error('用例已被修改。请保留当前编辑内容，重新读取后再保存。')
  return info.mode
}

async function replace(path: string, source: string, content: string) {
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

async function move(
  root: string,
  oldKey: string,
  newKey: string,
  source: string,
  content: string,
) {
  const base = join(root, 'docs/cases')
  const from = join(base, oldKey + '.md')
  const to = join(base, newKey + '.md')
  const edits = []
  for (const [stage, levels] of [
    ['jira', [jiraPattern]],
    ['regression', [slug, slug]],
  ] as const) {
    const dir = join(base, stage)
    const info = await lstat(dir).catch((e) => {
      if (e.code !== 'ENOENT') throw e
    })
    if (!info) continue
    if (!info.isDirectory()) throw new Error('请使用工作区内的真实目录。')
    for await (const path of files(dir, [...levels])) {
      if (path === from) continue
      const before = await readFile(path, 'utf8')
      if (!before.includes('relatedCases')) continue
      const after = redirectReference(before, oldKey, newKey)
      if (before !== after) edits.push({ path, before, after })
    }
  }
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

async function save(root: string, request: SaveCaseRequest) {
  const {
    folder,
    file,
    source,
    fields,
    fromFolder = folder,
    copy = false,
  } = request
  const creating = source === null
  if (
    typeof folder !== 'string' ||
    !validFolder(folder) ||
    typeof fromFolder !== 'string' ||
    !validFolder(fromFolder) ||
    typeof copy !== 'boolean' ||
    (copy &&
      (!fromFolder.startsWith('jira/') || !folder.startsWith('regression/'))) ||
    (creating
      ? file !== undefined || fromFolder !== folder || copy
      : typeof file !== 'string' ||
        !caseFile.test(file) ||
        file === 'CASE-0000.md' ||
        typeof source !== 'string')
  )
    throw new Error('用例路径无效。')
  const original = fromFolder + '/' + file
  if (!creating) {
    const path = join(await directory(root, fromFolder, false), file!)
    await check(path, source)
    if (fromFolder === folder) {
      await replace(path, source, serializeCase(original, source, fields))
      return file!
    }
  }
  const dir = await directory(root, folder, true)
  const names = new Set(await readdir(dir))
  let next = 1n
  for (const name of names) {
    if (!caseFile.test(name)) continue
    const n = BigInt(name.slice(5, -3))
    if (n >= next) next = n + 1n
  }
  const name =
    !copy && file && !names.has(file)
      ? file
      : 'CASE-' + String(next).padStart(4, '0') + '.md'
  const target = folder + '/' + name
  const oldKey = original.slice(0, -3)
  const data = { ...fields }
  if (source !== null && fromFolder.startsWith('jira/'))
    data.jiraId = fromFolder.split('/')[1]
  if (folder.startsWith('jira/')) {
    delete data.jiraId
    if (
      source !== null &&
      readCase(original, source).jira !== folder.split('/')[1]
    )
      data.jiraId = ''
  }
  const content = serializeCase(target, source, data, copy ? oldKey : undefined)
  if (source !== null && !copy)
    await move(root, oldKey, target.slice(0, -3), source, content)
  else await writeFile(join(dir, name), content, { flag: 'wx' })
  return name
}
