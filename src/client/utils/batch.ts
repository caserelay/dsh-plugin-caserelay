import {
  originalText,
  type Notice,
  msg,
  errorNotice,
  MessageError,
} from '@/shared/messages'
import { platformOptions } from '@/shared/cases'
import { mergeRules } from '@/shared/rules'
import type { RuleMap } from '@/types/cases'
import { complete, parseSteps } from '@/shared/steps'
import { targets } from '@/client/dsh/acceptance'
import { caseDirectory, groupByDirectory } from '@/client/utils/caseFilters'
import type { BatchRow } from '@/types/batch'
import type { CaseItem, CaseTarget } from '@/types/cases'
import type { Project } from '@/types/project'
import type { Job, JobRow } from '@/types/jobs'
import type { TaskQueue } from '@/client/tasks/queue'

export function formatBatchTitle(title: string) {
  const prefix = originalText('retest.start') + ' · '
  const offset = title.startsWith(prefix) ? prefix.length : 0
  const name = title.slice(offset)
  for (const scope of ['issue', 'group'] as const) {
    const action = originalText(`run.${scope}Action`)
    if (name === action || name.startsWith(action + ' '))
      return (
        title.slice(0, offset) +
        originalText(`run.${scope}Badge`) +
        name.slice(action.length)
      )
  }
  return title
}

export function errorPath(error: Notice) {
  return typeof error === 'string' ? error : String(error.params?.path ?? '')
}

// 先按完整目录分组，执行范围不随筛选、分页或手动勾选变化。
export function createGroupLookup(
  items: CaseItem[],
  errors: Notice[],
  stage: CaseTarget['stage'],
) {
  const prefix = stage + '/'
  const groups = groupByDirectory(
    items.filter((i) => i.path.startsWith(prefix)),
  )
  const linked = new Map<string, CaseItem[]>()
  if (stage === 'jira') {
    for (const item of items) {
      if (!item.path.startsWith('regression/') || !item.jira) continue
      const key = item.jira.toUpperCase()
      const rows = linked.get(key)
      if (rows) rows.push(item)
      else linked.set(key, [item])
    }
  }
  const incomplete = new Set(
    errors
      .map(errorPath)
      .filter((e) => e.startsWith(prefix))
      .map(caseDirectory),
  )
  return (query: string) => {
    const key = stage === 'jira' ? query.trim().toUpperCase() : query
    const cases = groups.get(key)
    if (!cases) return
    return {
      key,
      cases,
      linked: linked.get(key),
      incomplete: incomplete.has(key),
    }
  }
}

export function toggleCases(
  selected: Set<string>,
  items: CaseItem[],
  checked: boolean,
) {
  const next = new Set(selected)
  for (const item of items) {
    if (checked) next.add(item.path)
    else next.delete(item.path)
  }
  return next
}

export function executionPlatforms(selection: string) {
  return selection === 'both' ? platformOptions : [selection]
}

export function supportsPlatform(item: CaseItem, platform: string) {
  return !item.platforms.length || item.platforms.includes(platform)
}

// 每个平台单独成批。双端模式下，单端用例只列入其适用平台。
export function planByPlatform(
  items: CaseItem[],
  project: Project,
  name: string,
  selection: string,
  extra?: RuleMap,
) {
  return executionPlatforms(selection).map((platform) => {
    const applicable =
      selection === 'both'
        ? items.filter((item) => supportsPlatform(item, platform))
        : items
    const rows = planBatch(applicable, project, name, platform, extra)
    const ready = rows.flatMap(({ task }) => (task ? [task] : []))
    return { platform, rows, ready }
  })
}

// 每次调用沿用单平台任务的去重、调度和复测逻辑。
export async function startPlans(
  queue: TaskQueue,
  title: string,
  kind: Job['kind'],
  plans: JobRow[][],
  extraPrompt?: string,
) {
  const ids: string[] = []
  for (const rows of plans) {
    try {
      ids.push(await queue.start(title, kind, rows, extraPrompt))
    } catch (e) {
      if (!ids.length) throw e
      const reason = errorNotice(e, 'error.retryLater')
      throw new MessageError('error.desktopStarted', { reason }, { cause: e })
    }
  }
  return ids
}

export function planBatch(
  items: CaseItem[],
  project: Project,
  name: string,
  platform: string,
  extra?: RuleMap,
): BatchRow[] {
  return items.map((item) => {
    if (item.ruleError) return { item, reason: item.ruleError }
    const environment = targets(item, project).find((env) => env.name === name)
    if (!environment) return { item, reason: msg('status.wrongEnvironment') }
    if (!supportsPlatform(item, platform))
      return { item, reason: msg('status.wrongPlatform') }
    const outline = parseSteps(item.body)
    if (!outline || !complete(outline.steps))
      return { item, reason: msg('status.incompleteSteps') }
    return {
      item,
      task: {
        path: item.path,
        ...((item.resolvedRules || extra) && {
          rules: mergeRules(item.resolvedRules, extra),
        }),
        version: item.version,
        environment,
        platform,
        count: outline.steps.length,
        title: item.title,
        expected: outline.steps.map((s) => s.expected),
        actions: outline.steps.map((step) => step.action),
      },
    }
  })
}
