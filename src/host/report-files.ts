import {
  lstat,
  mkdir,
  readFile,
  writeFile,
  rename,
  unlink,
} from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { reportFolder } from '@/shared/reports'
import { readMarkdownReport } from '@/shared/markdown-report'

async function info(file: string) {
  return lstat(file).catch((e) => {
    if (e.code !== 'ENOENT') throw e
  })
}

// 路径来自校验过的环境名、用例目录和运行编号，逐层拒绝符号链接。
export async function projectFile(
  root: string,
  relative: string,
  create = false,
) {
  const parts = relative.split('/')
  if (parts.some((p) => !p || p === '.' || p === '..' || /[\\:]/.test(p)))
    throw new Error('项目路径无效。')
  const name = parts.pop()!
  let dir = root
  for (const part of parts) {
    dir = join(dir, part)
    if (create)
      await mkdir(dir).catch((e) => {
        if (e.code !== 'EEXIST') throw e
      })
    const stat = await info(dir)
    if (!stat && !create) return
    if (!stat?.isDirectory()) throw new Error('项目目录不能是符号链接。')
  }
  const file = join(dir, name)
  const stat = await info(file)
  if (stat && !stat.isFile()) throw new Error('报告或附件不能是符号链接。')
  return { file, stat }
}

export async function readProjectText(root: string, relative: string) {
  const target = await projectFile(root, relative)
  if (!target?.stat) return
  if (target.stat.size > 4 * 1024 * 1024) throw new Error('文件过大。')
  return readFile(target.file, 'utf8')
}

export async function readPublished(root: string, path: string) {
  const raw = await readProjectText(root, reportFolder + '/' + path)
  return raw === undefined ? undefined : readMarkdownReport(path, raw)
}

export async function writePublished(
  root: string,
  path: string,
  data: string | Buffer,
) {
  if (typeof data === 'string' && Buffer.byteLength(data) > 4 * 1024 * 1024)
    throw new Error('报告过大。')
  const target = await projectFile(root, reportFolder + '/' + path, true)
  if (!target) throw new Error('报告目录无效。')
  const temp = target.file + '.' + randomUUID() + '.tmp'
  await writeFile(temp, data, { mode: 0o600, flag: 'wx' })
  try {
    await rename(temp, target.file)
  } finally {
    await unlink(temp).catch((e) => {
      if (e.code !== 'ENOENT') throw e
    })
  }
}

export async function copyScreenshot(
  root: string,
  run: string,
  n: number,
  path: string,
) {
  const source = await projectFile(
    root,
    '.caserelay/checks/' + run + '/' + n + '.png',
  )
  if (!source?.stat || source.stat.size > 5 * 1024 * 1024)
    throw new Error('步骤截图缺失或超过 5 MiB。')
  const bytes = await readFile(source.file)
  if (
    !bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    throw new Error('步骤截图不是 PNG。')
  const existing = await projectFile(root, reportFolder + '/' + path)
  if (existing?.stat) {
    if (
      existing.stat.size !== bytes.length ||
      !(await readFile(existing.file)).equals(bytes)
    )
      throw new Error('已有截图与本次记录不一致。')
    return
  }
  await writePublished(root, path, bytes)
}
