import { caseFile, validFolder } from '@/shared/cases'
import type { Report } from '@/types/reports'

export const reportFolder = '.caserelay/reports'
export const reportId = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
export const outcomes = {
  passed: '通过',
  failed: '失败',
  blocked: '阻塞',
  cancelled: '已中断',
  unknown: '待核实',
}

export function outcomeLabel(
  report: Pick<Report, 'status' | 'preconditionBlocked'>,
) {
  return report.preconditionBlocked ? '前置条件阻塞' : outcomes[report.status]
}

export function summarizeOutcomes(
  rows: readonly { status?: Report['status'] }[],
  stopped = false,
) {
  const counts = { passed: 0, failed: 0, blocked: 0, unknown: 0, cancelled: 0 }
  let completed = 0
  for (const { status } of rows) {
    if (!status) continue
    counts[status]++
    completed++
  }
  const summary = (Object.keys(counts) as Report['status'][])
    .filter((key) => key === 'passed' || counts[key])
    .map((key) => outcomes[key] + ' ' + counts[key])
  if (stopped && completed < rows.length)
    summary.push('未执行 ' + (rows.length - completed))
  const tone = counts.failed
    ? 'danger'
    : counts.blocked || counts.unknown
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
    throw new Error('验收报告格式无效。')
  }
  if (
    !r ||
    ![r.id, r.batch].every(
      (id) => typeof id === 'string' && reportId.test(id),
    ) ||
    !Number.isSafeInteger(r.total) ||
    r.total < 1 ||
    !Number.isSafeInteger(r.started) ||
    !Number.isFinite(new Date(r.started).getTime()) ||
    ![r.path, r.title, r.environment, r.text, r.status].every(
      (v) => typeof v === 'string',
    ) ||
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
