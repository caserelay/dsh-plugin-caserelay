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
import { parseReport, reportFolder } from '@/shared/reports'

export async function saveReport(root: string, input: unknown) {
  const report = parseReport(input)
  const content = JSON.stringify(report, null, 2) + '\n'
  if (Buffer.byteLength(content) > 1024 * 1024)
    throw new Error('报告超过 1 MiB。')
  let directory = root
  for (const part of reportFolder.split('/')) {
    directory = join(directory, part)
    await mkdir(directory, { mode: 0o700 }).catch((error) => {
      if (error.code !== 'EEXIST') throw error
    })
    if (!(await lstat(directory)).isDirectory())
      throw new Error('报告目录不能是符号链接。')
  }
  const file = join(directory, report.id + '.json')
  const previous = await lstat(file).catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
  if (previous) {
    if (!previous.isFile() || previous.size > 1024 * 1024)
      throw new Error('报告文件无效。')
    const old = parseReport(JSON.parse(await readFile(file, 'utf8')))
    if (
      old.id !== report.id ||
      old.path !== report.path ||
      old.started !== report.started ||
      old.batch !== report.batch
    )
      throw new Error('任务编号冲突。')
    if (
      old.status !== 'unknown' ||
      (report.status === 'unknown' &&
        old.available.length >= report.available.length)
    )
      return
  }
  const temp = join(directory, randomUUID() + '.tmp')
  await writeFile(temp, content, { flag: 'wx', mode: 0o600 })
  try {
    await rename(temp, file)
  } finally {
    await unlink(temp).catch((e) => {
      if (e.code !== 'ENOENT') throw e
    })
  }
}
