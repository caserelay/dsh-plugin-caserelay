import { MessageError } from '@/shared/messages'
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
import {
  jobsFolder,
  jobPending,
  parseJob,
  receiptsFolder,
  runnable,
  jobTask,
  jobPrompt,
  rerunRow,
} from '@/shared/jobs'
import { sameTarget } from '@/shared/retests'
import { restoreArchivedBatch } from '@/shared/archive'
import { loadRule } from '@/host/rules'
import { sameRules, rulePath, sameRule } from '@/shared/rules'
import {
  listProjectFiles,
  projectFile,
  readPublished,
  readProjectText,
} from './report-files'
import { createHash } from 'node:crypto'
import {
  hubBatchId,
  reportId,
  sameRetest,
  isArchiveBatch,
} from '@/shared/reports'
import type { Receipt } from '@/types/execution'

async function location(root: string, folder: string, id: string) {
  if (!reportId.test(id)) throw new MessageError('error.invalidTask')
  let dir = root
  for (const name of folder.split('/')) {
    dir = join(dir, name)
    await mkdir(dir, { mode: 0o700 }).catch((e) => {
      if (e.code !== 'EEXIST') throw e
    })
    if (!(await lstat(dir)).isDirectory())
      throw new MessageError('error.taskSymlink')
  }
  return join(dir, id + '.json')
}
async function load(file: string) {
  const stat = await lstat(file).catch((e) => {
    if (e.code !== 'ENOENT') throw e
  })
  if (!stat) return
  if (!stat.isFile() || stat.size > 4 * 1024 * 1024)
    throw new MessageError('error.taskFile')
  return parseJob(JSON.parse(await readFile(file, 'utf8')))
}

export async function readJob(root: string, id: string) {
  const job = await load(await location(root, jobsFolder, id))
  if (job && job.id !== id) throw new MessageError('error.taskMismatch')
  const parent = job?.rows[0].retest?.batch
  if (
    job &&
    parent &&
    reportId.test(parent) &&
    !jobPending(job) &&
    !(await projectFile(root, jobsFolder + '/' + parent + '.json'))?.stat
  ) {
    const batch = hubBatchId(job.created, job.id)
    for (const row of job.rows) {
      if (!row.task || !row.run) continue
      const report = await readPublished(
        root,
        row.task.environment.name +
          '/' +
          row.path.slice(0, -3) +
          '_' +
          batch +
          '.md',
      )
      if (report && 'id' in report) restoreArchivedBatch(row, report)
    }
  }
  return job
}

export async function assertNotRunning(
  root: string,
  target: string | ReadonlySet<string>,
  reports?: ReadonlySet<string>,
) {
  const paths = typeof target === 'string' ? new Set([target]) : target
  for (const entry of await listProjectFiles(root, jobsFolder)) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue
    const id = entry.name.slice(0, -5)
    if (!reportId.test(id)) continue
    const job = await readJob(root, id)
    if (!job || !jobPending(job)) continue
    const active = job.rows.find(
      (row) =>
        paths.has(row.path) &&
        (!reports ||
          (row.run && reports.has(row.run.id)) ||
          (row.retest &&
            (reports.has(row.retest.original) ||
              reports.has(row.retest.previous)))),
    )
    if (active) throw new MessageError('error.busy', { path: active.path })
  }
}

// One writer per job. A stale panel must never submit the next case.
const writers = new Set<string>()
export async function saveJob(root: string, value: unknown) {
  const job = parseJob(value)
  if (job.revision === 1) {
    const parent = job.rows[0].retest?.batch
    if (
      parent &&
      reportId.test(parent) &&
      !(await projectFile(root, jobsFolder + '/' + parent + '.json'))?.stat
    )
      throw new MessageError('error.originalGone')
    if (job.rerunOf) {
      const source = await readJob(root, job.rerunOf)
      if (source?.id !== job.rerunOf)
        throw new MessageError('error.rerunMissing')
      const row = job.rows[0]
      const previous = row.retest!.previous
      const original = source.rows.find((item) => item.run?.id === previous)
      // 旧任务把通信异常记为失败。仅按同一次执行的归档报告修正内存状态。
      if (original?.task && original.status === 'failed') {
        const batch = hubBatchId(source.created, source.id)
        const report = await readPublished(
          root,
          original.task.environment.name +
            '/' +
            original.path.slice(0, -3) +
            '_' +
            batch +
            '.md',
        )
        if (
          report &&
          'id' in report &&
          report.id === previous &&
          report.started === original.run?.started &&
          report.platform === original.task.platform &&
          report.status === 'error'
        )
          original.status = 'error'
      }
      const prior = rerunRow(source, previous)
      if (
        !sameRetest(row.retest, prior.retest) ||
        !sameTarget(jobTask(job, row.task!), prior.task) ||
        jobPrompt(job) !== jobPrompt(source)
      )
        throw new MessageError('error.rerunChanged')
    } else if (job.rows[0].retest && isArchiveBatch(job.rows[0].retest.batch)) {
      const [env, batch] = job.rows[0].retest.batch.split('@')
      for (const row of runnable(job)) {
        const original = await readPublished(
          root,
          env + '/' + row.path.slice(0, -3) + '_' + batch + '.md',
        )
        const source = await readProjectText(root, 'docs/cases/' + row.path)
        if (
          !original ||
          !('id' in original) ||
          original.id !== row.retest?.original ||
          original.originalBatchId ||
          original.platform !== row.task!.platform ||
          row.task!.environment.name !== env ||
          !source ||
          (original.caseRevision &&
            createHash('sha256')
              .update(source.replaceAll('\r\n', '\n'))
              .digest('hex') !== original.caseRevision)
        )
          throw new MessageError('error.originalChanged')
        const rules = jobTask(job, row.task!).rules
        if (job.reuseRules) {
          if (!sameRules(original.snapshots, rules))
            throw new MessageError('error.rulesMismatch')
        } else
          for (const [key, rule] of Object.entries(rules ?? {})) {
            if (!sameRule(rule, await loadRule(root, key)))
              throw new MessageError('error.rulesChanged')
          }
      }
    } else if (job.reuseRules) {
      const source = await load(
        await location(root, jobsFolder, job.rows[0].retest!.batch),
      )
      for (const row of runnable(job)) {
        const original = source?.rows.find(
          (r) => r.path === row.path && r.run?.id === row.retest!.original,
        )
        if (
          !source ||
          !original?.task ||
          !sameRules(
            jobTask(source, original.task).rules,
            jobTask(job, row.task!).rules,
          )
        )
          throw new MessageError('error.snapshot')
      }
    } else
      for (const [key, rule] of Object.entries(job.rules ?? {})) {
        if (!sameRule(rule, await loadRule(root, key)))
          throw new MessageError('error.newPlan', { value: rulePath(key) })
      }
  }
  const file = await location(root, jobsFolder, job.id)
  const json = JSON.stringify(job)
  if (Buffer.byteLength(json) > 4 * 1024 * 1024)
    throw new MessageError('error.planSize')
  if (writers.has(file)) throw new MessageError('error.updating')
  writers.add(file)
  try {
    const previous = await readJob(root, job.id)
    if (
      (previous?.revision ?? 0) + 1 !== job.revision ||
      (previous &&
        (previous.created !== job.created ||
          previous.rows.length !== job.rows.length ||
          previous.rows.some(
            (row, i) =>
              row.path !== job.rows[i].path ||
              JSON.stringify(row.task?.ruleKeys) !==
                JSON.stringify(job.rows[i].task?.ruleKeys) ||
              !sameRetest(row.retest, job.rows[i].retest),
          ) ||
          previous.rerunOf !== job.rerunOf ||
          previous.reuseRules !== job.reuseRules ||
          JSON.stringify(previous.rules) !== JSON.stringify(job.rules) ||
          (['stopped', 'finished'].includes(previous.state) &&
            job.state !== previous.state)))
    )
      throw new MessageError('error.changedWindow')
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
    throw new MessageError('error.noRun')
  const file = await location(root, receiptsFolder, receipt.runId)
  const json = JSON.stringify(receipt)
  if (Buffer.byteLength(json) > 768 * 1024)
    throw new MessageError('error.resultSize')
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
      throw new MessageError('error.resultConflict', undefined, { cause: e })
  }
}
