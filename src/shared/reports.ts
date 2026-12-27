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
    text: r.text,
    actions: r.actions,
    expected: r.expected,
    available: r.available,
  }
}
