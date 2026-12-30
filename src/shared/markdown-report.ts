import { parse, stringify } from 'yaml'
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
  if (!header) throw new Error('报告缺少 Frontmatter。')
  const fields = parse(header[1], { maxAliasCount: 0 })
  if (!fields || typeof fields !== 'object' || Array.isArray(fields))
    throw new Error('报告 Frontmatter 无效。')
  return fields as Record<string, unknown>
}
export interface Summary extends BatchPlan {
  batch: string
  platform: string
  total: number
}

function required(value: unknown): string {
  if (typeof value !== 'string' || !value.trim())
    throw new Error('报告字段缺失。')
  return value
}

export function readMarkdownReport(
  path: string,
  source: string,
): Report | Summary {
  const f = frontmatter(source)
  const env = required(f.environment)
  const title = required(f.title)
  const site = required(f.site)
  const started = Date.parse(required(f.executedAt))
  const platform = f.platform === undefined ? '' : required(f.platform)
  if (
    !environmentPattern.test(env) ||
    !Number.isFinite(started) ||
    !path.startsWith(env + '/') ||
    (platform && platform !== 'pc' && platform !== 'mb')
  )
    throw new Error('报告环境、时间或平台无效。')
  const file = path.slice(env.length + 1)
  const batchId = f.batchId === undefined ? undefined : required(f.batchId)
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
      throw new Error('批次清单无效。')
    return {
      batch: archiveBatch(env, batchId),
      title,
      platform,
      caseKeys: keys,
      total: Number(f.total),
      skipped: Number.isSafeInteger(f.skipped) ? Number(f.skipped) : 0,
    }
  }
  const key = f.caseKey
  const token = file.slice(file.lastIndexOf('/') + 1, -3)
  if (
    !validCaseKey(key) ||
    !file.startsWith(key + '_') ||
    !file.endsWith('.md') ||
    (batchId &&
      (!batchPattern.test(batchId) || file !== key + '_' + batchId + '.md'))
  )
    throw new Error('报告路径与用例不一致。')
  const tool = required(f.tool)
  const id = f.reportId === undefined ? path : required(f.reportId)
  if (f.reportId !== undefined && !reportId.test(id))
    throw new Error('报告编号无效。')
  const originalBatchId =
    f.originalBatchId === undefined ? undefined : required(f.originalBatchId)
  if (
    originalBatchId &&
    (!batchId ||
      !batchPattern.test(originalBatchId) ||
      originalBatchId === batchId)
  )
    throw new Error('原始批次无效。')
  const status = (Object.keys(states) as Report['status'][]).find(
    (k) => states[k] === f.status,
  )
  if (!status) throw new Error('报告状态无效。')
  const snapshots: RuleMap = {}
  if (f.ruleSnapshots !== undefined) {
    if (!Array.isArray(f.ruleSnapshots)) throw new Error('业务规则快照无效。')
    for (const rule of f.ruleSnapshots) {
      const key = rule?.key
      if (!validRuleKey(key) || !validRule(rule) || snapshots[key])
        throw new Error('业务规则快照无效。')
      snapshots[key] = { title: rule.title, body: rule.body }
    }
  }
  const preconditionBlocked =
    f.preconditionBlocked === undefined
      ? undefined
      : required(f.preconditionBlocked)
  const cleanupIssue =
    f.cleanupIssue === undefined ? undefined : required(f.cleanupIssue)
  const steps = f.steps ?? []
  if (!Array.isArray(steps)) throw new Error('报告步骤无效。')
  const available: number[] = [],
    assets: Record<number, string> = {}
  const text = steps
    .map((step, index) => {
      const n = index + 1
      required(step?.action)
      required(step.expected)
      if (
        !['PASS', 'FAIL', 'BLOCKED'].includes(step.status) &&
        !(
          step.status === 'UNKNOWN' &&
          ['unknown', 'cancelled', 'failed', 'error'].includes(status)
        )
      )
        throw new Error('步骤状态无效。')
      const actual = required(step.actual).replace(/[\r\n]+/g, ' ')
      if (step.screenshot !== undefined) {
        const prefix = './assets/' + token + '/'
        const uri = required(step.screenshot)
        if (
          !uri.startsWith(prefix) ||
          !/^[-\w.\u4e00-\u9fff]+\.(png|jpe?g)$/i.test(uri.slice(prefix.length))
        )
          throw new Error('截图路径无效。')
        assets[n] = path.slice(0, path.lastIndexOf('/') + 1) + uri.slice(2)
        available.push(n)
      }
      return step.status === 'UNKNOWN'
        ? ''
        : n + '. ' + step.status + ' ' + actual
    })
    .filter(Boolean)
    .join('\n')
  const expectedStatus = steps.some(
    (s) =>
      s.status === 'FAIL' || (status === 'failed' && s.status === 'UNKNOWN'),
  )
    ? 'failed'
    : cleanupIssue || steps.some((s) => s.status === 'BLOCKED')
      ? 'blocked'
      : 'passed'
  if (
    (steps.length &&
      status !== 'unknown' &&
      status !== 'cancelled' &&
      status !== 'error' &&
      status !== expectedStatus) ||
    (status === 'error' && (text || cleanupIssue)) ||
    (preconditionBlocked && (status !== 'blocked' || steps.length !== 1))
  )
    throw new Error('报告与步骤状态不一致。')
  const plan = f.plannedSteps ?? steps
  if (!Array.isArray(plan)) throw new Error('计划步骤无效。')
  return {
    id,
    batch: batchId ? archiveBatch(env, batchId) : path,
    batchId,
    originalBatchId,
    title,
    site,
    tool,
    environment: env,
    platform,
    started,
    path: key + '.md',
    // 旧插件将模型传输中断写成 FAIL。只识别无步骤回执的明确错误。
    status:
      status === 'failed' &&
      f.reportId &&
      tool === 'Ego Lite' &&
      !text &&
      !cleanupIssue &&
      f.failureReason === 'DeepSeek Messages transport failed'
        ? 'error'
        : status,
    // 插件的多条任务需要批次清单才能确定完整验收范围。
    needsPlan: f.reportId !== undefined && f.singleCase !== true,
    total: 1,
    actions: plan.map((s) => required(s?.action)),
    expected: plan.map((s) => required(s?.expected)),
    available,
    assets,
    preconditionBlocked,
    cleanupIssue,
    snapshots: Object.keys(snapshots).length ? snapshots : undefined,
    caseRevision:
      typeof f.caseRevision === 'string' ? f.caseRevision : undefined,
    text: preconditionBlocked
      ? ''
      : text || String(f.failureReason ?? f.actualResult ?? ''),
  }
}
