import type { CaseFilters, CaseItem, CaseTarget } from '@/types/cases'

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

export function caseDirectory(path: string) {
  const [stage, folder, feature] = path.split('/', 3)
  return stage === 'jira' ? folder : folder + ' / ' + feature
}

export function groupByDirectory(items: CaseItem[]) {
  const groups = new Map<string, CaseItem[]>()
  for (const item of items) {
    const directory = caseDirectory(item.path)
    const rows = groups.get(directory)
    if (rows) rows.push(item)
    else groups.set(directory, [item])
  }
  return groups
}

export function catalogCases(items: CaseItem[], stage?: CaseTarget['stage']) {
  if (!stage) return [...items].sort(newestFirst)
  const selected = items
    .filter((item) => stageOf(item.path) === stage)
    .sort(newestFirst)
  // 先把同一工单或功能的用例排在一起，分页仍以用例条数为准。
  return [...groupByDirectory(selected).values()].flat()
}

export function textOptions(values: string[]) {
  return [...new Set(values)]
    .sort((a, b) => a.localeCompare(b, 'zh-CN'))
    .map((id) => ({ id, label: id }))
}

export function caseOptions(
  items: CaseItem[],
  categories: string[] = [],
  tags: string[] = [],
) {
  return {
    categoryOptions: textOptions(
      [...categories, ...items.map((item) => item.category)].filter(Boolean),
    ),
    tagOptions: textOptions(
      [...tags, ...items.flatMap((item) => item.tags)].filter(Boolean),
    ),
  }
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
  const options = caseOptions(platformCases, categories, tags)
  const matches = platformCases.filter(
    (item) =>
      (!stages.length || stages.includes(stageOf(item.path))) &&
      (!categories.length || categories.includes(item.category)) &&
      (!tags.length || item.tags.some((tag) => tags.includes(tag))) &&
      [item.path, item.jira, item.title, item.summary].some((s) =>
        s.toLowerCase().includes(needle),
      ),
  )
  return { matches, ...options }
}
