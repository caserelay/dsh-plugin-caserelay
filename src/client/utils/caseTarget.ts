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
    if (!jiraPattern.test(jira))
      throw new Error('请填写完整的 Jira 编号，例如 DEMO-123。')
    return 'jira/' + jira
  }
  if (!slug.test(target.module) || !slug.test(target.feature))
    throw new Error(
      '请填写业务模块和子功能，使用小写英文、数字或单个连字符，例如 tasks、edit-title。',
    )
  if (jira && !jiraPattern.test(jira))
    throw new Error('请检查关联的 Jira 编号。')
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
