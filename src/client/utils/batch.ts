import { jiraPattern } from '@/shared/cases'
import { complete, parseSteps } from '@/shared/steps'
import { targets } from '@/client/dsh/acceptance'
import type { BatchRow } from '@/types/batch'
import type { CaseItem } from '@/types/cases'
import type { Project } from '@/types/project'

export function ticketScope(items: CaseItem[], query: string) {
  const key = query.trim().toUpperCase()
  if (!jiraPattern.test(key)) return
  const cases = items.filter((item) =>
    item.path.startsWith('jira/' + key + '/'),
  )
  if (!cases.length) return
  return {
    key,
    cases,
    linked: items.filter(
      (item) =>
        item.path.startsWith('regression/') && item.jira.toUpperCase() === key,
    ),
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
): BatchRow[] {
  return items.map((item) => {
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
