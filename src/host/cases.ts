import { MessageError } from '@/shared/messages'
import { lstat, mkdir, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { validFolder, caseFile, serializeCase, readCase } from '@/shared/cases'
import { environmentPattern, reportFolder } from '@/shared/reports'
import { assertNotRunning } from './jobs'
import { legacyReports, listProjectFiles } from './report-files'
import type { CaseItem, SaveCaseRequest } from '@/types/cases'
import {
  check,
  replace,
  move,
  references,
  removeFiles,
  withProjectWrite,
} from './edits'
import { loadRule } from './rules'

export function saveCase(root: string, request: SaveCaseRequest) {
  return withProjectWrite(root, () => save(root, request))
}

async function validateRules(root: string, path: string, source: string) {
  for (const key of readCase(path, source).rules ?? [])
    if (!(await loadRule(root, key)))
      throw new MessageError('error.ruleNotFound', { value: key })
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
      throw new MessageError('error.realFolder')
  }
  return dir
}

type DeleteTarget = Pick<CaseItem, 'path' | 'source'>

export function deleteCase(
  root: string,
  target: DeleteTarget | DeleteTarget[],
) {
  return withProjectWrite(root, async () => {
    const items = Array.isArray(target) ? target : [target]
    if (!items.length) throw new MessageError('error.noDeleteCases')
    const paths = new Set<string>()
    const files: DeleteTarget[] = []
    for (const item of items) {
      if (typeof item?.path !== 'string' || typeof item.source !== 'string')
        throw new MessageError('error.caseArg')
      const { path, source } = item
      const parts = path.split('/')
      const file = parts.pop()!
      const folder = parts.join('/')
      if (!validFolder(folder) || !caseFile.test(file))
        throw new MessageError('error.casePath')
      if (paths.has(path))
        throw new MessageError('error.caseDuplicate', { value: path })
      paths.add(path)
      const absolute = join(await directory(root, folder, false), file)
      await check(absolute, source, path)
      readCase(path, source)
      files.push({ path: absolute, source })
    }
    await assertNotRunning(root, paths)
    // 一次清理全部引用，避免先删除的用例改写同批其他用例的原文。
    const keys = new Set(items.map(({ path }) => path.slice(0, -3)))
    const edits = await references(root, 'relatedCases', keys, '')
    await removeFiles(files, edits)
  })
}

// 报告按完整用例路径关联，仍有归档时不可把编号分配给新用例。
async function usedNames(root: string, folder: string, dir: string) {
  const names = new Set(await readdir(dir))
  for (const env of await listProjectFiles(root, reportFolder)) {
    if (!env.isDirectory() || !environmentPattern.test(env.name)) continue
    const location = [reportFolder, env.name, folder].join('/')
    for (const file of await listProjectFiles(root, location)) {
      if (file.isFile() && file.name.endsWith('.md') && file.name.includes('_'))
        names.add(file.name.split('_')[0] + '.md')
    }
  }
  for await (const report of legacyReports(root)) {
    if (report.path.startsWith(folder + '/'))
      names.add(report.path.slice(folder.length + 1))
  }
  return names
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
    throw new MessageError('error.casePath')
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
  const names = await usedNames(root, folder, dir)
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
