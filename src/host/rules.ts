import { MessageError } from '@/shared/messages'
import {
  lstat,
  mkdir,
  readFile,
  readdir,
  unlink,
  writeFile,
} from 'node:fs/promises'
import { validGroup, validRuleKey } from '@/shared/rule-refs'
import { check, replace, move, references, withProjectWrite } from './edits'
import { join } from 'node:path'
import { readRule, rulePath, serializeRule } from '@/shared/rules'
import type { SaveRuleRequest } from '@/types/cases'

async function directory(root: string, group: string, create: boolean) {
  if (!validGroup(group)) throw new MessageError('error.ruleGroup')
  const parts = ['docs', 'rules', group]
  let dir = root
  for (const part of parts) {
    dir = join(dir, part)
    if (create)
      await mkdir(dir).catch((e) => {
        if (e.code !== 'EEXIST') throw e
      })
    const stat = await lstat(dir).catch((e) => {
      if (e.code !== 'ENOENT') throw e
    })
    if (!stat) return
    if (!stat.isDirectory()) throw new MessageError('error.ruleLink')
  }
  return dir
}

async function location(root: string, key: string) {
  if (!validRuleKey(key)) throw new MessageError('error.rulePath')
  const [group, id] = key.split('/')
  const dir = await directory(root, group, false)
  return dir && join(dir, id + '.md')
}

async function current(file: string) {
  const info = await lstat(file).catch((e) => {
    if (e.code !== 'ENOENT') throw e
  })
  if (!info) return null
  if (!info.isFile()) throw new MessageError('error.ruleFile')
  return readFile(file, 'utf8')
}

export async function loadRule(root: string, key: string) {
  const file = await location(root, key)
  const source = file ? await current(file) : null
  return source === null ? undefined : readRule(source)
}

export function saveRule(root: string, input: SaveRuleRequest) {
  return withProjectWrite(root, async () => {
    const { key, group, previous, rule } = input
    if (
      !validGroup(group) ||
      (key === undefined
        ? previous !== null || !rule
        : !validRuleKey(key) || typeof previous !== 'string')
    )
      throw new MessageError('error.rulePath')
    const from = key && (await location(root, key))
    if (key && (!from || (await current(from)) !== previous))
      throw new MessageError('error.ruleChanged')
    if (rule === null) {
      if (!from || !key || previous === null)
        throw new MessageError('error.ruleRequired')
      const edits = await references(root, 'rules', key, '')
      if (edits.length)
        throw new MessageError('error.inUse', { count: edits.length })
      await check(from, previous)
      await unlink(from)
      return
    }
    const content = serializeRule(rule, previous)
    if (from && previous !== null && key?.split('/')[0] === group) {
      await replace(from, previous, content)
      return key
    }
    const dir = (await directory(root, group, true))!
    let next = 1n
    for (const file of await readdir(dir)) {
      if (
        !file.endsWith('.md') ||
        !validRuleKey(group + '/' + file.slice(0, -3))
      )
        continue
      const n = BigInt(file.slice(5, -3))
      if (n >= next) next = n + 1n
    }
    const target = group + '/RULE-' + String(next).padStart(4, '0')
    const to = join(root, rulePath(target))
    if (from && key && previous !== null)
      await move(
        from,
        to,
        previous,
        content,
        await references(root, 'rules', key, target),
      )
    else await writeFile(to, content, { flag: 'wx' })
    return target
  })
}
