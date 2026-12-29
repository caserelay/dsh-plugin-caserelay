import {
  lstat,
  mkdir,
  readFile,
  rename,
  unlink,
  writeFile,
} from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { jobsFolder, parseJob, receiptsFolder, runnable } from '@/shared/jobs'
import { loadRule } from '@/host/rules'
import { ruleFolder, rulePath, sameRule } from '@/shared/rules'
import { reportId } from '@/shared/reports'
import type { Receipt } from '@/types/execution'

async function location(root: string, folder: string, id: string) {
  if (!reportId.test(id)) throw new Error('无效的任务编号。')
  let dir = root
  for (const name of folder.split('/')) {
    dir = join(dir, name)
    await mkdir(dir, { mode: 0o700 }).catch((e) => {
      if (e.code !== 'EEXIST') throw e
    })
    if (!(await lstat(dir)).isDirectory())
      throw new Error('任务目录不能是符号链接。')
  }
  return join(dir, id + '.json')
}
async function load(file: string) {
  const stat = await lstat(file).catch((e) => {
    if (e.code !== 'ENOENT') throw e
  })
  if (!stat) return
  if (!stat.isFile() || stat.size > 4 * 1024 * 1024)
    throw new Error('任务文件无效。')
  return parseJob(JSON.parse(await readFile(file, 'utf8')))
}

// One writer per job. A stale panel must never submit the next case.
const writers = new Set<string>()
export async function saveJob(root: string, value: unknown) {
  const job = parseJob(value)
  if (job.revision === 1) {
    for (const folder of new Set(
      runnable(job).map((row) => ruleFolder(row.path)),
    )) {
      if (!sameRule(job.rules?.[folder], await loadRule(root, folder)))
        throw new Error(rulePath(folder) + ' 已变化，请重新读取后制定新计划。')
    }
  }
  const file = await location(root, jobsFolder, job.id)
  const json = JSON.stringify(job)
  if (Buffer.byteLength(json) > 4 * 1024 * 1024)
    throw new Error('执行计划过大，请分批执行。')
  if (writers.has(file)) throw new Error('任务正在更新，请刷新任务。')
  writers.add(file)
  try {
    const previous = await load(file)
    if (
      (previous?.revision ?? 0) + 1 !== job.revision ||
      (previous &&
        (previous.created !== job.created ||
          JSON.stringify(previous.rules) !== JSON.stringify(job.rules) ||
          (['stopped', 'finished'].includes(previous.state) &&
            job.state !== previous.state)))
    )
      throw new Error('任务已在其他窗口变更，请刷新任务。')
    const temp = file + '.' + randomUUID() + '.tmp'
    try {
      await writeFile(temp, json, { mode: 0o600, flag: 'wx' })
      await rename(temp, file)
    } finally {
      await unlink(temp).catch((e) => {
        if (e.code !== 'ENOENT') throw e
      })
    }
  } finally {
    writers.delete(file)
  }
}

// A valid tool callback can outlive the panel and the session event window.
export async function storeReceipt(
  root: string,
  jobId: string,
  receipt: Receipt,
) {
  const job = await load(await location(root, jobsFolder, jobId))
  if (
    !job ||
    job.id !== jobId ||
    !job.rows.some((row) => row.run?.id === receipt.runId)
  )
    throw new Error('未找到对应的执行记录。')
  const file = await location(root, receiptsFolder, receipt.runId)
  const json = JSON.stringify(receipt)
  if (Buffer.byteLength(json) > 768 * 1024)
    throw new Error('回执过大，请精简步骤说明。')
  try {
    await writeFile(file, json, { flag: 'wx', mode: 0o600 })
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
    const info = await lstat(file)
    if (
      !info.isFile() ||
      info.size > 768 * 1024 ||
      (await readFile(file, 'utf8')) !== json
    )
      throw new Error('本次任务已收到不同的回执。', { cause: e })
  }
}
