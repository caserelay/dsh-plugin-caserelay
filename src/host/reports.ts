import { MessageError } from '@/shared/messages'
import { createHash } from 'node:crypto'
import {
  hubBatchId,
  isArchiveBatch,
  parseReport,
  sameRetest,
} from '@/shared/reports'
import { markdown, readMarkdownReport, states } from '@/shared/markdown-report'
import { jobTask, runnable } from '@/shared/jobs'
import { readStepResults } from '@/shared/step-results'
import { readJob } from './jobs'
import { withProjectWrite } from './edits'
import {
  readProjectText,
  readPublished,
  writePublished,
  copyScreenshot,
} from './report-files'
import type { Job } from '@/types/jobs'
import type { Report } from '@/types/reports'

export function saveReport(root: string, input: unknown) {
  return withProjectWrite(root, () => save(root, parseReport(input)))
}

async function sourceBatch(root: string, report: Report) {
  if (!report.retest) return
  const { batch } = report.retest
  if (isArchiveBatch(batch)) {
    if (!batch.startsWith(report.environment + '@'))
      throw new MessageError('error.envMismatch')
    return batch.split('@')[1]
  }
  const original = await readJob(root, batch)
  if (!original) throw new MessageError('error.noBatch')
  return hubBatchId(original.created, batch)
}

async function save(root: string, r: Report) {
  const job = await readJob(root, r.batch)
  const row = job?.rows.find((row) => row.run?.id === r.id)
  if (
    job &&
    (!row?.task ||
      row.run?.started !== r.started ||
      row.path !== r.path ||
      row.task.environment.name !== r.environment ||
      row.task.platform !== r.platform ||
      runnable(job).length !== r.total ||
      !sameRetest(row.retest, r.retest))
  )
    throw new MessageError('error.reportMismatch')
  if (!job && r.total > 1) throw new MessageError('error.noPlan')
  const config = await readProjectText(root, 'config/env/default.json')
  const site = config && JSON.parse(config).site
  if (typeof site !== 'string' || !site.trim())
    throw new MessageError('error.site')
  const batchId = hubBatchId(job?.created ?? r.started, r.batch)
  const originalBatchId = await sourceBatch(root, r)
  const caseKey = r.path.slice(0, -3)
  const path = r.environment + '/' + caseKey + '_' + batchId + '.md'
  const existing = await readPublished(root, path)
  if (existing) {
    if (
      !('id' in existing) ||
      existing.id !== r.id ||
      existing.started !== r.started ||
      existing.originalBatchId !== originalBatchId ||
      existing.platform !== r.platform
    )
      throw new MessageError('error.reportId')
    if (
      existing.status !== 'unknown' ||
      (r.status === 'unknown' &&
        existing.available.length >= r.available.length)
    ) {
      if (job && r.total > 1)
        await summary(root, job, existing, batchId, site, originalBatchId)
      return
    }
  }

  const { results, note } = readStepResults(r.text, r.actions.length)
  const planned = r.actions.map((action, i) => ({
    action,
    expected: r.expected[i],
  }))
  const steps = r.preconditionBlocked
    ? [
        {
          action: '检查前置条件',
          expected: '满足用例执行条件',
          actual: r.preconditionBlocked,
          status: 'BLOCKED',
        },
      ]
    : planned.flatMap((plan, i) => {
        const result = results.get(i + 1)
        if (result) return [{ ...plan, ...result }]
        if (!r.available.some((n) => n >= i + 1)) return []
        return [
          { ...plan, status: 'UNKNOWN', actual: '未收到此步骤的有效回执' },
        ]
      })
  const base = path.slice(path.lastIndexOf('/') + 1, -3)
  const images = new Map<number, string>()
  for (const n of r.available)
    images.set(
      n,
      './assets/' + base + '/' + String(n).padStart(2, '0') + '.png',
    )
  const snapshots = job && row?.task ? jobTask(job, row.task).rules : undefined
  const failureReason =
    r.preconditionBlocked ||
    steps.find((step) => step.status === 'FAIL')?.actual ||
    r.cleanupIssue ||
    steps.find((step) => step.status === 'BLOCKED')?.actual ||
    note
  const source = await readProjectText(root, 'docs/cases/' + r.path)
  const fields = {
    source: 'plugin',
    title: r.title,
    caseKey,
    batchId,
    originalBatchId,
    reportId: r.id,
    singleCase: r.total === 1 ? true : undefined,
    site,
    environment: r.environment,
    platform: r.platform,
    executedAt: new Date(r.started).toISOString(),
    tool: 'Ego Lite',
    status: states[r.status],
    caseRevision: source
      ? createHash('sha256')
          .update(source.replaceAll('\r\n', '\n'))
          .digest('hex')
      : undefined,
    failureReason:
      failureReason ||
      (r.status === 'unknown' ? '回执或截图不完整。' : undefined),
    actualResult:
      failureReason ||
      (r.status === 'passed' ? steps.length + ' 步全部通过。' : undefined),
    evidence: '已保存 ' + images.size + ' 张截图。',
    preconditionBlocked: r.preconditionBlocked,
    cleanupIssue: r.cleanupIssue,
    ruleSnapshots: snapshots
      ? Object.entries(snapshots).map(([key, { title, body }]) => ({
          key,
          title,
          body,
        }))
      : undefined,
    plannedSteps:
      r.preconditionBlocked || steps.length !== planned.length
        ? planned
        : undefined,
    steps: steps.length
      ? steps.map((step, i) => ({ ...step, screenshot: images.get(i + 1) }))
      : undefined,
  }
  const content = markdown(fields)
  readMarkdownReport(path, content)
  for (const [n, image] of images) {
    await copyScreenshot(
      root,
      r.id,
      n,
      path.slice(0, path.lastIndexOf('/') + 1) + image.slice(2),
    )
  }
  await writePublished(root, path, content)
  if (job && r.total > 1)
    await summary(root, job, r, batchId, site, originalBatchId)
}

async function summary(
  root: string,
  job: Job,
  r: Report,
  batchId: string,
  site: string,
  originalBatchId?: string,
) {
  const path = r.environment + '/batches/' + batchId + '.md'
  const old = await readPublished(root, path)
  const rows = runnable(job)
  const caseKeys = rows.map((row) => row.path.slice(0, -3))
  if (
    old &&
    (!('caseKeys' in old) ||
      old.caseKeys.join() !== caseKeys.join() ||
      old.platform !== r.platform)
  )
    throw new MessageError('error.batchId')
  const fields = {
    source: 'plugin',
    title: job.title,
    batchId,
    originalBatchId,
    site,
    environment: r.environment,
    platform: r.platform,
    executedAt: new Date(job.created).toISOString(),
    total: caseKeys.length,
    ...(await reportCounts(root, r.environment, batchId, caseKeys)),
    skipped: job.rows.length - caseKeys.length,
    caseKeys,
  }
  const content = markdown(fields)
  readMarkdownReport(path, content)
  await writePublished(root, path, content)
}

export async function reportCounts(
  root: string,
  environment: string,
  batchId: string,
  caseKeys: string[],
  exclude?: ReadonlySet<string>,
) {
  const counts = {
    PASS: 0,
    FAIL: 0,
    ERROR: 0,
    BLOCKED: 0,
    UNKNOWN: 0,
    CANCELLED: 0,
    FLAKY: 0,
  }
  let completed = 0
  // 以归档明细为准，重试写入不会重复计数。
  for (const key of caseKeys) {
    if (exclude?.has(key)) continue
    const detail = await readPublished(
      root,
      environment + '/' + key + '_' + batchId + '.md',
    )
    if (!detail || !('id' in detail)) continue
    counts[states[detail.status]]++
    completed++
  }
  return { completed, ...counts, remaining: caseKeys.length - completed }
}
