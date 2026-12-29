import { validFolder, caseFile } from '@/shared/cases'
import { ruleFolder, validRule } from '@/shared/rules'
import type { Acceptance } from '@/types/execution'
import { outcomes, reportId } from '@/shared/reports'
import type { Job, JobRow } from '@/types/jobs'

export const jobsFolder = '.caserelay/tasks'
export const receiptsFolder = '.caserelay/receipts'
export const currentRow = (job: Job) =>
  job.rows.find((row) => row.task && !row.status)
export const runnable = (job: Job) => job.rows.filter((row) => row.task)
export function jobTask(job: Job, task: Acceptance): Acceptance {
  return { ...task, rule: job.rules?.[ruleFolder(task.path)] }
}
export const jobPrompt = (job: Job) =>
  job.extraPrompt ??
  (job.kind === 'single' ? job.rows[0].task?.extraPrompt : undefined)

const text = (v: unknown) => typeof v === 'string' && !!v.trim()
function validRow(row: JobRow) {
  if (!row || !text(row.path) || !text(row.title)) return false
  const parts = row.path.split('/')
  if (!caseFile.test(parts.pop() || '') || !validFolder(parts.join('/')))
    return false
  const { task, run, status } = row
  if (!task) return text(row.reason) && !run && !status
  const env = task.environment
  return (
    !row.reason &&
    task.rule === undefined &&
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
    throw new Error('执行计划无效，请重新读取用例和环境。')
  }
  if (
    !job ||
    !text(job.id) ||
    !reportId.test(job.id) ||
    !text(job.title) ||
    (job.extraPrompt !== undefined && typeof job.extraPrompt !== 'string') ||
    typeof job.note !== 'string' ||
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
  if (job.rules !== undefined) {
    const folders = new Set(queue.map((row) => ruleFolder(row.path)))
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
  const next = currentRow(job)
  for (const row of queue) {
    const task = row.task!
    if (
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
