import { isNotice, MessageError } from '@/shared/messages'
import { validRuleKey } from './rule-refs'
import { validFolder, caseFile } from '@/shared/cases'
import { ruleFolder, validRule } from '@/shared/rules'
import type { Acceptance } from '@/types/execution'
import {
  archiveBatch,
  hubBatchId,
  outcomes,
  reportId,
  validRetest,
} from '@/shared/reports'
import type { Job, JobRow } from '@/types/jobs'

export const jobsFolder = '.caserelay/tasks'
export const receiptsFolder = '.caserelay/receipts'
export const currentRow = (job: Job) =>
  job.rows.find((row) => row.task && !row.status)
// stopped 表示不再派发。已提交的请求仍需等待 DSH 确认中断或返回结果。
export const awaitingStop = (job: Job) =>
  job.state === 'stopped' && !!currentRow(job)?.run
export const jobPending = (job: Job) =>
  job.state === 'running' || job.state === 'paused' || awaitingStop(job)
export const runnable = (job: Job) => job.rows.filter((row) => row.task)

// 与批次报告一致，按本轮最早的执行记录取值，不计入排队时间。
export function jobStartedAt(job: Job) {
  let started: number | undefined
  for (const { run } of job.rows) {
    if (run && (started === undefined || run.started < started))
      started = run.started
  }
  return started
}

// 单条删除和跨页清空共用同一组保护条件。复测既可能引用本地任务，也可能引用归档批次。
export function removableJobs(jobs: readonly Job[]) {
  const batches = new Set<string>()
  const runs = new Set<string>()
  for (const job of jobs) {
    if (!jobPending(job)) continue
    if (job.rerunOf) batches.add(job.rerunOf)
    for (const { retest } of job.rows) {
      if (!retest) continue
      batches.add(retest.batch)
      runs.add(retest.original)
      runs.add(retest.previous)
    }
  }
  return jobs.filter((job) => {
    if (jobPending(job) || batches.has(job.id)) return false
    if (runs.size && job.rows.some((row) => row.run && runs.has(row.run.id)))
      return false
    if (!batches.size) return true
    const env = runnable(job)[0].task!.environment.name
    return !batches.has(archiveBatch(env, hubBatchId(job.created, job.id)))
  })
}

export function jobTask(job: Job, task: Acceptance): Acceptance {
  // 旧任务按用例目录保存快照，新任务显式列出每条用例的规则。
  if (task.rules) return task
  const folder = ruleFolder(task.path)
  const keys = task.ruleKeys ?? (job.rules?.[folder] ? [folder] : [])
  return {
    ...task,
    rules: keys.length
      ? Object.fromEntries(keys.map((key) => [key, job.rules![key]]))
      : undefined,
  }
}
export const jobPrompt = (job: Job) =>
  job.extraPrompt ??
  (job.kind === 'single' ? job.rows[0].task?.extraPrompt : undefined)

export function canRerun(status: JobRow['status']) {
  return status === 'unknown' || status === 'error'
}

export function rerunRow(source: Job, runId: string) {
  const row = source.rows.find((item) => item.run?.id === runId)
  if (!row?.task || !canRerun(row.status))
    throw new MessageError('error.rerunOnly')
  return {
    path: row.path,
    title: row.title,
    task: jobTask(source, row.task),
    retest: {
      batch: row.retest?.batch ?? source.id,
      original: row.retest?.original ?? runId,
      previous: runId,
    },
  }
}

const text = (v: unknown) => typeof v === 'string' && !!v.trim()
function validRow(row: JobRow) {
  if (!row || !text(row.path) || !text(row.title)) return false
  const parts = row.path.split('/')
  if (!caseFile.test(parts.pop() || '') || !validFolder(parts.join('/')))
    return false
  const { task, run, status } = row
  if (!task)
    return (
      (typeof row.reason === 'string'
        ? text(row.reason)
        : isNotice(row.reason)) &&
      !run &&
      !status &&
      row.retest === undefined
    )
  const env = task.environment
  return (
    !row.reason &&
    task.rules === undefined &&
    (task.ruleKeys === undefined ||
      (Array.isArray(task.ruleKeys) &&
        new Set(task.ruleKeys).size === task.ruleKeys.length &&
        task.ruleKeys.every(
          (key) => validRuleKey(key) || key === ruleFolder(row.path),
        ))) &&
    task.path === row.path &&
    task.title === row.title &&
    (task.extraPrompt === undefined || typeof task.extraPrompt === 'string') &&
    text(task.version) &&
    env &&
    text(env.version) &&
    text(env.name) &&
    /^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(env.name) &&
    typeof env.origin === 'string' &&
    /^https?:\/\//.test(env.origin) &&
    URL.parse(env.origin)?.origin === env.origin &&
    env.baseURL === env.origin &&
    ['pc', 'mb'].includes(task.platform) &&
    Number.isSafeInteger(task.count) &&
    task.count > 0 &&
    [task.actions, task.expected].every(
      (xs) => Array.isArray(xs) && xs.length === task.count && xs.every(text),
    ) &&
    (!run ||
      (text(run.id) &&
        reportId.test(run.id) &&
        Number.isSafeInteger(run.started) &&
        text(run.requestId) &&
        text(run.sessionId))) &&
    (status === undefined ||
      (run && typeof status === 'string' && Object.hasOwn(outcomes, status)))
  )
}

export function parseJob(value: unknown): Job {
  const job = value as Job
  const invalid = () => {
    throw new MessageError('error.plan')
  }
  if (
    !job ||
    !text(job.id) ||
    !reportId.test(job.id) ||
    !text(job.title) ||
    (job.extraPrompt !== undefined && typeof job.extraPrompt !== 'string') ||
    !isNotice(job.note) ||
    !Number.isSafeInteger(job.revision) ||
    job.revision < 1 ||
    !Number.isSafeInteger(job.created) ||
    !['single', 'batch'].includes(job.kind) ||
    !['running', 'paused', 'finished', 'stopped'].includes(job.state) ||
    !Array.isArray(job.rows) ||
    !job.rows.every(validRow) ||
    new Set(job.rows.map((row) => row.path)).size !== job.rows.length
  )
    return invalid()
  const queue = runnable(job)
  const folders = new Set<string>()
  for (const { task, path } of queue) {
    if (task!.ruleKeys === undefined) folders.add(ruleFolder(path))
    for (const key of task!.ruleKeys ?? []) {
      if (!validRule(job.rules?.[key])) return invalid()
      folders.add(key)
    }
  }
  if (job.rules !== undefined) {
    if (
      !job.rules ||
      typeof job.rules !== 'object' ||
      Array.isArray(job.rules) ||
      Object.entries(job.rules).some(
        ([key, rule]) => !folders.has(key) || !validRule(rule),
      )
    )
      return invalid()
  }
  if (!queue.length || (job.kind === 'single' && job.rows.length !== 1))
    return invalid()
  const first = queue[0].task!
  const original = queue[0].retest?.batch
  if (
    job.reuseRules !== undefined &&
    (!original || typeof job.reuseRules !== 'boolean')
  )
    return invalid()
  if (original && queue.length !== job.rows.length) return invalid()
  if (
    job.rerunOf !== undefined &&
    (!original ||
      job.kind !== 'single' ||
      job.reuseRules !== undefined ||
      typeof job.rerunOf !== 'string' ||
      !reportId.test(job.rerunOf) ||
      job.rerunOf === job.id)
  )
    return invalid()
  const next = currentRow(job)
  for (const row of queue) {
    const task = row.task!
    if (
      row.retest?.batch !== original ||
      (row.retest !== undefined &&
        !validRetest(row.retest, job.id, row.run?.id)) ||
      task.environment.name !== first.environment.name ||
      task.environment.origin !== first.environment.origin ||
      task.environment.version !== first.environment.version ||
      task.platform !== first.platform ||
      (row.run && !row.status && row !== next)
    )
      return invalid()
  }
  if (job.state === 'finished' && next) return invalid()
  return job
}
