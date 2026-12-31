import { MessageError } from '@/shared/messages'
import { jiraPattern, slug } from '@/shared/cases'
import { stageOf } from '@/client/utils/caseFilters'
import type { CaseTarget, CaseItem } from '@/types/cases'

export function initialTarget(item?: CaseItem, copy = false): CaseTarget {
  const regression = item && stageOf(item.path) === 'regression'
  const [, module, feature] = regression ? item.path.split('/') : []
  return {
    stage: regression || copy ? 'regression' : 'jira',
    module: module ?? '',
    feature: feature ?? '',
  }
}

export function targetFolder(target: CaseTarget, jira: string) {
  if (target.stage === 'jira') {
    if (!jiraPattern.test(jira)) throw new MessageError('error.jiraKey')
    return 'jira/' + jira
  }
  if (!slug.test(target.module) || !slug.test(target.feature))
    throw new MessageError('error.module')
  if (jira && !jiraPattern.test(jira))
    throw new MessageError('error.linkedIssue')
  return 'regression/' + target.module + '/' + target.feature
}

export function relatedItems(items: CaseItem[], item: CaseItem) {
  const key = item.path.slice(0, -3)
  return items.filter(
    (other) =>
      other.path !== item.path &&
      (item.relatedCases?.includes(other.path.slice(0, -3)) ||
        other.relatedCases?.includes(key)),
  )
}
