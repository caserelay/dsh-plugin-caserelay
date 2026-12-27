import type { CaseFilters, CaseItem } from '@/types/cases'

export function caseId(path: string) {
  return path.slice(path.lastIndexOf('/') + 1, -3)
}

const byNumber = new Intl.Collator('en', { numeric: true })

export function newestFirst(left: CaseItem, right: CaseItem) {
  return (
    (right.createdAt ?? '').localeCompare(left.createdAt ?? '') ||
    byNumber.compare(caseId(right.path), caseId(left.path))
  )
}

export const stageLabels = { jira: '需求验收', regression: '稳定回归' }

export function stageOf(path: string) {
  return path.startsWith('jira/') ? 'jira' : 'regression'
}

export function textOptions(values: string[]) {
  return [...new Set(values)]
    .sort((a, b) => a.localeCompare(b, 'zh-CN'))
    .map((id) => ({ id, label: id }))
}

export function filterCases(
  items: CaseItem[],
  { query, stages, platforms, categories, tags }: CaseFilters,
) {
  const needle = query.trim().toLowerCase()
  const platformCases = platforms.length
    ? items.filter((item) => item.platforms.some((p) => platforms.includes(p)))
    : items

  // Keep selected values removable even if the platform changes.
  const categoryOptions = textOptions([
    ...categories,
    ...platformCases.map((item) => item.category),
  ])
  const tagOptions = textOptions([
    ...tags,
    ...platformCases.flatMap((item) => item.tags),
  ])
  const matches = platformCases.filter(
    (item) =>
      (!stages.length || stages.includes(stageOf(item.path))) &&
      (!categories.length || categories.includes(item.category)) &&
      (!tags.length || item.tags.some((tag) => tags.includes(tag))) &&
      [item.path, item.jira, item.title, item.summary].some((s) =>
        s.toLowerCase().includes(needle),
      ),
  )
  return { matches, categoryOptions, tagOptions }
}
