import { mergeRules } from '@/shared/rules'
import type { RuleMap } from '@/types/cases'
import { complete, parseSteps } from '@/shared/steps'
import { targets } from '@/client/dsh/acceptance'
import { caseDirectory, groupByDirectory } from '@/client/utils/caseFilters'
import type { BatchRow } from '@/types/batch'
import type { CaseItem, CaseTarget } from '@/types/cases'
import type { Project } from '@/types/project'

export function formatBatchTitle(title: string) {
  return title.replace(/^(复测 · )?执行(整单|整组)(?=\s|$)/, '$1$2执行')
}

// 先按完整目录分组，执行范围不随筛选、分页或手动勾选变化。
export function createGroupLookup(
  items: CaseItem[],
  errors: string[],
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
    errors.filter((e) => e.startsWith(prefix)).map(caseDirectory),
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
    if (!environment) return { item, reason: '不适用该环境' }
    if (item.platforms.length && !item.platforms.includes(platform))
      return { item, reason: '不适用该平台' }
    const outline = parseSteps(item.body)
    if (!outline || !complete(outline.steps))
      return { item, reason: '步骤与预期结果不完整或无法配对' }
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
