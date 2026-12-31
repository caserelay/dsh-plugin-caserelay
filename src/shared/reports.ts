import { originalText, MessageError } from '@/shared/messages'
import { caseFile, validFolder } from '@/shared/cases'
import type { Report, RetestLink } from '@/types/reports'

export const reportFolder = 'docs/reports/env'
export const legacyReportFolder = '.caserelay/reports'
export const batchPattern = /^\d{4}-\d\d-\d\d_\d{6}_[a-f0-9]{8}$/
export const environmentPattern =
  /^[\p{L}\p{N}](?:[\p{L}\p{N} ._-]*[\p{L}\p{N}._-])?$/u
export const archiveBatch = (env: string, batchId: string) =>
  env + '@' + batchId
export function isArchiveBatch(id: string) {
  const [env, batch, ...rest] = id.split('@')
  return (
    !rest.length && environmentPattern.test(env) && batchPattern.test(batch)
  )
}
export function hubBatchId(created: number, id: string) {
  const [date, time] = new Date(created).toISOString().split('T')
  return (
    date + '_' + time.slice(0, 8).replaceAll(':', '') + '_' + id.slice(0, 8)
  )
}
export const reportId = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
export function validRetest(link: RetestLink, batch: string, id?: string) {
  return (
    !!link &&
    typeof link.batch === 'string' &&
    (reportId.test(link.batch) || isArchiveBatch(link.batch)) &&
    [link.original, link.previous].every(
      (value) => typeof value === 'string' && reportId.test(value),
    ) &&
    link.batch !== batch &&
    link.original !== id &&
    link.previous !== id
  )
}

export function sameRetest(a?: RetestLink, b?: RetestLink) {
  return (
    a?.batch === b?.batch &&
    a?.original === b?.original &&
    a?.previous === b?.previous
  )
}

export const outcomes = {
  passed: originalText('status.passed'),
  flaky: originalText('status.flaky'),
  failed: originalText('status.failed'),
  error: originalText('status.error'),
  blocked: originalText('status.blocked'),
  cancelled: originalText('status.interrupted'),
  unknown: originalText('status.unknown'),
}

export function outcomeLabel(
  report: Pick<Report, 'status' | 'preconditionBlocked'>,
) {
  return report.preconditionBlocked
    ? originalText('status.precondition')
    : outcomes[report.status]
}

export function summarizeOutcomes(
  rows: readonly { status?: Report['status'] }[],
  stopped = false,
  t = originalText,
) {
  const counts = {
    passed: 0,
    flaky: 0,
    failed: 0,
    error: 0,
    blocked: 0,
    unknown: 0,
    cancelled: 0,
  }
  let completed = 0
  for (const { status } of rows) {
    if (!status) continue
    counts[status]++
    completed++
  }
  const summary = (Object.keys(counts) as Report['status'][])
    .filter((key) => key === 'passed' || counts[key])
    .map(
      (key) =>
        t(key === 'cancelled' ? 'status.interrupted' : `status.${key}`) +
        ' ' +
        counts[key],
    )
  if (stopped && completed < rows.length)
    summary.push(t('status.notRun') + ' ' + (rows.length - completed))
  const tone = counts.failed
    ? 'danger'
    : counts.error || counts.blocked || counts.unknown
      ? 'warning'
      : stopped || counts.cancelled
        ? 'neutral'
        : completed && completed === rows.length
          ? 'success'
          : 'info'
  return { completed, summary: summary.join(' · '), tone } as const
}

export function reportsForCase(reports: Record<string, Report>, path: string) {
  return Object.values(reports)
    .filter((report) => report.path === path)
    .sort((a, b) => b.started - a.started)
}

export function parseReport(input: unknown): Report {
  const r = input as Report
  const invalid = () => {
    throw new MessageError('error.reportFormat')
  }
  if (
    !r ||
    ![r.id, r.batch].every(
      (id) => typeof id === 'string' && reportId.test(id),
    ) ||
    (r.retest !== undefined && !validRetest(r.retest, r.batch, r.id)) ||
    !Number.isSafeInteger(r.total) ||
    r.total < 1 ||
    !Number.isSafeInteger(r.started) ||
    !Number.isFinite(new Date(r.started).getTime()) ||
    ![r.path, r.title, r.environment, r.text, r.status].every(
      (v) => typeof v === 'string',
    ) ||
    !environmentPattern.test(r.environment) ||
    !Object.hasOwn(outcomes, r.status) ||
    !['pc', 'mb'].includes(r.platform)
  )
    return invalid()
  const parts = r.path.split('/')
  if (!caseFile.test(parts.pop() || '') || !validFolder(parts.join('/')))
    return invalid()
  if (
    ![r.actions, r.expected].every(
      (arr) =>
        Array.isArray(arr) &&
        arr.length &&
        arr.every((v) => typeof v === 'string'),
    ) ||
    r.actions.length !== r.expected.length ||
    !Array.isArray(r.available) ||
    !r.available.every(
      (n, i) =>
        Number.isSafeInteger(n) &&
        n > (r.available[i - 1] ?? 0) &&
        n <= r.actions.length,
    ) ||
    (r.status === 'passed' && r.available.length !== r.actions.length)
  )
    return invalid()
  const { preconditionBlocked, cleanupIssue } = r
  for (const message of [preconditionBlocked, cleanupIssue]) {
    if (
      message !== undefined &&
      (typeof message !== 'string' || !message.trim())
    )
      return invalid()
  }
  if (
    preconditionBlocked &&
    (r.status !== 'blocked' ||
      r.text.trim() ||
      r.available.some((n) => n !== 1))
  )
    return invalid()
  if (cleanupIssue && r.status !== 'blocked' && r.status !== 'failed')
    return invalid()

  // 旧回执可能把前置阻塞重复写给每一步。只识别明确说明尚未操作的现场。
  const initial =
    r.status === 'blocked' && r.available.every((n) => n === 1)
      ? r.text.match(
          /^1\. BLOCKED ([^\r\n]*前置条件[^\r\n]*未执行任何(?:用例)?操作[^\r\n]*)(?:\r?\n\d+\. BLOCKED [^\r\n]+)*$/,
        )?.[1]
      : undefined
  const reason = preconditionBlocked || initial
  return {
    id: r.id,
    batch: r.batch,
    ...(r.retest && { retest: r.retest }),
    total: r.total,
    started: r.started,
    path: r.path,
    title: r.title,
    environment: r.environment,
    platform: r.platform,
    status: r.status,
    text: reason ? '' : r.text,
    ...(reason && { preconditionBlocked: reason }),
    ...(cleanupIssue && { cleanupIssue }),
    actions: r.actions,
    expected: r.expected,
    available: r.available,
  }
}
