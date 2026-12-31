import { MessageError } from '@/shared/messages'
import {
  lstat,
  mkdir,
  readFile,
  readdir,
  writeFile,
  rename,
  unlink,
} from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import {
  legacyReportFolder,
  parseReport,
  reportFolder,
  reportId,
} from '@/shared/reports'
import { readMarkdownReport } from '@/shared/markdown-report'

async function info(file: string) {
  return lstat(file).catch((e) => {
    if (e.code !== 'ENOENT') throw e
  })
}

// 路径来自校验过的环境名、用例目录和运行编号，逐层拒绝符号链接。
async function directory(root: string, parts: string[], create: boolean) {
  let dir = root
  for (const part of parts) {
    dir = join(dir, part)
    if (create)
      await mkdir(dir).catch((e) => {
        if (e.code !== 'EEXIST') throw e
      })
    const stat = await info(dir)
    if (!stat && !create) return
    if (!stat?.isDirectory()) throw new MessageError('error.projectLink')
  }
  return dir
}

function segments(relative: string) {
  const parts = relative.split('/')
  if (parts.some((p) => !p || p === '.' || p === '..' || /[\\:]/.test(p)))
    throw new MessageError('error.projectPath')
  return parts
}

export async function listProjectFiles(root: string, relative: string) {
  const dir = await directory(root, segments(relative), false)
  return dir ? readdir(dir, { withFileTypes: true }) : []
}

export async function projectFile(
  root: string,
  relative: string,
  create = false,
) {
  const parts = segments(relative)
  const name = parts.pop()!
  const dir = await directory(root, parts, create)
  if (!dir) return
  const file = join(dir, name)
  const stat = await info(file)
  if (stat && !stat.isFile()) throw new MessageError('error.reportLink')
  return { file, stat }
}

export async function readProjectText(root: string, relative: string) {
  const target = await projectFile(root, relative)
  if (!target?.stat) return
  if (target.stat.size > 4 * 1024 * 1024)
    throw new MessageError('error.fileSize')
  return readFile(target.file, 'utf8')
}

export async function* legacyReports(root: string) {
  for (const entry of await listProjectFiles(root, legacyReportFolder)) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue
    const id = entry.name.slice(0, -5)
    if (!reportId.test(id)) continue
    const source = await readProjectText(
      root,
      legacyReportFolder + '/' + entry.name,
    )
    if (!source) continue
    let report
    try {
      report = parseReport(JSON.parse(source.replace(/^\uFEFF/, '')))
    } catch {
      // 列表已单独提示损坏的旧报告，不影响其他用例的编号分配。
      continue
    }
    if (report.id === id) yield report
  }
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
    throw new MessageError('error.reportSize')
  const target = await projectFile(root, reportFolder + '/' + path, true)
  if (!target) throw new MessageError('error.reportFolder')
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
    throw new MessageError('error.screenshotSize')
  const bytes = await readFile(source.file)
  if (
    !bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    throw new MessageError('error.png')
  const existing = await projectFile(root, reportFolder + '/' + path)
  if (existing?.stat) {
    if (
      existing.stat.size !== bytes.length ||
      !(await readFile(existing.file)).equals(bytes)
    )
      throw new MessageError('error.imageMismatch')
    return
  }
  await writePublished(root, path, bytes)
}
