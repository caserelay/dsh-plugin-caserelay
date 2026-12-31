import { MessageError } from '@/shared/messages'
import { parse, stringify } from 'yaml'
import { readReportFields } from './report-fields'
import { validFolder, caseFile } from './cases'
import { validRuleKey } from './rule-refs'
import { validRule } from './rules'
import {
  archiveBatch,
  batchPattern,
  environmentPattern,
  reportId,
} from './reports'
import type { Report, BatchPlan } from '@/types/reports'
import type { RuleMap } from '@/types/cases'

export const states = {
  passed: 'PASS',
  failed: 'FAIL',
  error: 'ERROR',
  blocked: 'BLOCKED',
  unknown: 'UNKNOWN',
  cancelled: 'CANCELLED',
  flaky: 'FLAKY',
} as const

export function markdown(fields: Record<string, unknown>, body = '') {
  return (
    '---\n' +
    stringify(fields, {
      lineWidth: 0,
      defaultKeyType: 'PLAIN',
      defaultStringType: 'QUOTE_SINGLE',
    }) +
    '---\n' +
    (body ? '\n' + body + '\n' : '')
  )
}

export function validCaseKey(key: unknown): key is string {
  if (typeof key !== 'string') return false
  const parts = key.split('/')
  return caseFile.test(parts.pop() + '.md') && validFolder(parts.join('/'))
}

export function frontmatter(source: string) {
  const header =
    /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(source)
  if (!header) throw new MessageError('error.reportHeader')
  const fields = parse(header[1], { maxAliasCount: 0 })
  if (!fields || typeof fields !== 'object' || Array.isArray(fields))
    throw new MessageError('error.reportMeta')
  return fields as Record<string, unknown>
}
export interface Summary extends BatchPlan {
  batch: string
  platform: string
  total: number
}

export function readMarkdownReport(
  path: string,
  source: string,
): Report | Summary {
  const f = frontmatter(source)
  const file = path.slice(path.indexOf('/') + 1)
  const data = readReportFields(f, file)
  const {
    environment: env,
    title,
    site,
    batchId,
    originalBatchId,
    steps,
    preconditionBlocked,
    cleanupIssue,
  } = data
  const started = Date.parse(data.executedAt)
  const platform = data.platform ?? ''
  if (!environmentPattern.test(env) || !path.startsWith(env + '/'))
    throw new MessageError('error.reportEnv')
  if (file.startsWith('batches/')) {
    const keys = f.caseKeys ?? []
    if (
      !batchId ||
      !batchPattern.test(batchId) ||
      file !== 'batches/' + batchId + '.md' ||
      !Array.isArray(keys) ||
      !keys.every(validCaseKey) ||
      new Set(keys).size !== keys.length ||
      !Number.isSafeInteger(f.total) ||
      Number(f.total) < 1 ||
      (keys.length && keys.length !== f.total)
    )
      throw new MessageError('error.batchList')
    return {
      batch: archiveBatch(env, batchId),
      title,
      platform,
      caseKeys: keys,
      total: Number(f.total),
      skipped: Number.isSafeInteger(f.skipped) ? Number(f.skipped) : 0,
    }
  }
  const key = data.caseKey
  if (
    !validCaseKey(key) ||
    !file.startsWith(key + '_') ||
    !file.endsWith('.md') ||
    (batchId &&
      (!batchPattern.test(batchId) || file !== key + '_' + batchId + '.md'))
  )
    throw new MessageError('error.reportPath')
  const id = data.reportId ?? path
  if (data.reportId !== undefined && !reportId.test(id))
    throw new MessageError('error.reportKey')
  if (originalBatchId && !batchPattern.test(originalBatchId))
    throw new MessageError('error.originalBatch')
  const status = (Object.keys(states) as Report['status'][]).find(
    (k) => states[k] === data.status,
  )
  if (!status) throw new MessageError('error.reportStatus')
  const snapshots: RuleMap = {}
  for (const rule of data.ruleSnapshots) {
    if (!validRuleKey(rule.key) || !validRule(rule))
      throw new MessageError('error.ruleMeta')
    snapshots[rule.key] = { title: rule.title, body: rule.body }
  }
  const available: number[] = [],
    assets: Record<number, string> = {}
  const text = steps
    .map((step, index) => {
      const n = index + 1
      const actual = step.actual.replace(/[\r\n]+/g, ' ')
      if (step.screenshot) {
        assets[n] =
          path.slice(0, path.lastIndexOf('/') + 1) + step.screenshot.slice(2)
        available.push(n)
      }
      return step.status === 'UNKNOWN'
        ? ''
        : n + '. ' + step.status + ' ' + actual
    })
    .filter(Boolean)
    .join('\n')
  const plan = data.plannedSteps ?? steps
  return {
    id,
    source: data.source,
    duration: data.duration,
    reportUrl: data.reportUrl,
    testLocation: data.testLocation,
    attempts: data.attempts,
    actualResult: data.actualResult,
    failureReason: data.failureReason,
    evidence: data.evidence,
    batch: batchId ? archiveBatch(env, batchId) : path,
    batchId,
    originalBatchId,
    title,
    site,
    tool: data.tool,
    environment: env,
    platform,
    started,
    path: key + '.md',
    status,
    // 插件的多条任务需要批次清单才能确定完整验收范围。
    needsPlan: data.reportId !== undefined && data.singleCase !== true,
    total: 1,
    actions: plan.map((s) => s.action),
    expected: plan.map((s) => s.expected),
    available,
    assets,
    preconditionBlocked,
    cleanupIssue,
    snapshots: Object.keys(snapshots).length ? snapshots : undefined,
    caseRevision: data.caseRevision,
    text: preconditionBlocked
      ? ''
      : text || (data.failureReason ?? data.actualResult ?? ''),
  }
}
