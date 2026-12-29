import {
  lstat,
  mkdir,
  readFile,
  rename,
  unlink,
  writeFile,
} from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { readRule, rulePath, serializeRule } from '@/shared/rules'
import type { BusinessRule } from '@/types/cases'

async function location(root: string, folder: string, create: boolean) {
  const parts = rulePath(folder).split('/')
  const name = parts.pop()!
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
    if (!stat.isDirectory()) throw new Error('业务规则目录不能是符号链接。')
  }
  return join(dir, name)
}

async function current(file: string) {
  const info = await lstat(file).catch((e) => {
    if (e.code !== 'ENOENT') throw e
  })
  if (!info) return null
  if (!info.isFile()) throw new Error('业务规则需要使用普通文件。')
  return readFile(file, 'utf8')
}

export async function loadRule(root: string, folder: string) {
  const file = await location(root, folder, false)
  const source = file ? await current(file) : null
  return source === null ? undefined : readRule(source)
}

const writers = new Set<string>()
export async function saveRule(
  root: string,
  input: {
    folder: string
    previous: string | null
    rule: BusinessRule | null
  },
) {
  const { folder, previous, rule } = input
  const source = rule === null ? null : serializeRule(rule, previous)
  const file = await location(root, folder, source !== null)
  if (!file || writers.has(file))
    throw new Error('业务规则已变化，请重新读取。')
  writers.add(file)
  try {
    if ((await current(file)) !== previous)
      throw new Error('业务规则已变化，请重新读取后再编辑。')
    if (source === null) {
      if (previous !== null) await unlink(file)
    } else if (previous === null) {
      await writeFile(file, source, { flag: 'wx' })
    } else {
      const temp = file + '.' + randomUUID() + '.tmp'
      try {
        await writeFile(temp, source, {
          flag: 'wx',
          mode: (await lstat(file)).mode,
        })
        if ((await current(file)) !== previous)
          throw new Error('业务规则已变化，请重新读取。')
        await rename(temp, file)
      } finally {
        await unlink(temp).catch((e) => {
          if (e.code !== 'ENOENT') throw e
        })
      }
    }
  } finally {
    writers.delete(file)
  }
}
