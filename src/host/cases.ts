import { lstat, mkdir, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { validFolder, caseFile, serializeCase, readCase } from '@/shared/cases'
import type { SaveCaseRequest } from '@/types/cases'
import { check, replace, move, references, withProjectWrite } from './edits'
import { loadRule } from './rules'

export function saveCase(root: string, request: SaveCaseRequest) {
  return withProjectWrite(root, () => save(root, request))
}

async function validateRules(root: string, path: string, source: string) {
  for (const key of readCase(path, source).rules ?? [])
    if (!(await loadRule(root, key))) throw new Error('业务规则不存在：' + key)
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
      const content = serializeCase(original, source, fields)
      await validateRules(root, original, content)
      await replace(path, source, content)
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
  await validateRules(root, target, content)
  if (source !== null && !copy)
    await move(
      join(root, 'docs/cases', original),
      join(dir, name),
      source,
      content,
      await references(root, 'relatedCases', oldKey, target.slice(0, -3)),
    )
  else await writeFile(join(dir, name), content, { flag: 'wx' })
  return name
}
