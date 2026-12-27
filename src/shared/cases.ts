import { parseDocument } from 'yaml'
import type { CaseFields, CaseItem } from '@/types/cases'

export const jiraPattern = /^[A-Z][A-Z0-9_]*-\d+$/
export const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const caseFile = /^CASE-(?:\d{4}|[1-9]\d{4,})\.md$/
export function validFolder(folder: string) {
  const [kind, a, b, ...extra] = folder.split('/')
  if (extra.length || !a) return false
  return kind === 'jira'
    ? b === undefined && jiraPattern.test(a)
    : kind === 'regression' && slug.test(a) && !!b && slug.test(b)
}
export const platformOptions = ['pc', 'mb'] as const

function split(source: string) {
  const match = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source)
  if (!match) throw new Error('缺少用例信息。')
  const doc = parseDocument(match[1])
  if (doc.errors.length || doc.warnings.length)
    throw new Error('用例信息格式有误。')
  return { doc, body: source.slice(match[0].length) }
}

function creationDate(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return
  const date = new Date(value)
  if (Number.isFinite(date.getTime()) && date.toISOString().startsWith(value))
    return value
}

function issueLink(value: unknown) {
  if (typeof value !== 'string') return
  try {
    const url = new URL(value)
    if (
      ['https:', 'http:'].includes(url.protocol) &&
      !url.username &&
      !url.password
    )
      return url.href
  } catch {
    // Invalid optional links should not hide the case.
  }
}

export function readCase(path: string, source: string): CaseItem {
  const { doc, body } = split(source)
  const data = doc.toJS({ maxAliasCount: 20 })
  const [kind, a] = path.split('/')
  const field = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  if (!field(data?.title)) throw new Error('缺少用例标题。')
  const lastUpdated =
    typeof data.lastUpdated === 'string' ? Date.parse(data.lastUpdated) : NaN
  const platforms: unknown = data.platforms ?? []
  const environments: unknown = data.environments ?? []
  if (
    !Array.isArray(platforms) ||
    !platforms.every((p) => p === 'pc' || p === 'mb') ||
    !Array.isArray(environments) ||
    !environments.every((e) => typeof e === 'string' && e.trim())
  )
    throw new Error('平台或适用环境配置有误。')
  return {
    platforms: [...new Set(platforms)],
    environments: environments.map((e) => e.trim()),
    path,
    source,
    body,
    title: field(data.title),
    summary: field(data.summary),
    category:
      field(data.category) || (kind === 'regression' ? a : 'unclassified'),
    tags: Array.isArray(data.tags) ? data.tags.map(field).filter(Boolean) : [],
    jira: kind === 'jira' ? a : field(data.jiraId),
    relatedCases: Array.isArray(data.relatedCases)
      ? data.relatedCases.map(field).filter(Boolean)
      : [],
    jiraUrl: issueLink(data.jiraUrl),
    createdAt: creationDate(data.createdAt),
    lastUpdated: Number.isFinite(lastUpdated) ? lastUpdated : undefined,
  }
}

export function serializeCase(
  path: string,
  source: string | null,
  fields: CaseFields,
  copyOf?: string,
) {
  const { title, category, summary, tags, body } = fields
  if (
    ![title, category, summary, body].every((v) => typeof v === 'string') ||
    !title.trim() ||
    !Array.isArray(tags) ||
    !tags.every((v) => typeof v === 'string' && v.trim())
  )
    throw new Error('请检查用例标题和标签。')
  if (
    fields.platforms !== undefined &&
    (!Array.isArray(fields.platforms) ||
      !fields.platforms.length ||
      fields.platforms.some((p) => p !== 'pc' && p !== 'mb'))
  )
    throw new Error('请至少选择一个有效的适用平台。')
  const previous = source === null ? null : readCase(path, source)
  const doc = source === null ? parseDocument('{}') : split(source).doc
  if (!previous) {
    const map = doc.contents
    if (map && 'flow' in map) map.flow = false
    doc.set('platforms', fields.platforms ?? ['pc'])
  }
  if (copyOf) {
    doc.set('relatedCases', [copyOf])
    doc.delete('lastUpdated')
  }
  if (!previous || copyOf) {
    const now = new Date()
    doc.set(
      'createdAt',
      new Date(now.getTime() - now.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 10),
    )
  }
  if (
    previous &&
    fields.platforms &&
    JSON.stringify(previous.platforms) !== JSON.stringify(fields.platforms)
  )
    doc.set('platforms', fields.platforms)
  for (const key of ['title', 'category', 'summary', 'tags'] as const) {
    if (JSON.stringify(previous?.[key]) !== JSON.stringify(fields[key]))
      doc.set(key, fields[key])
  }
  if (fields.jiraId !== undefined) {
    const key = fields.jiraId
    if (typeof key !== 'string' || (key && !jiraPattern.test(key)))
      throw new Error('Jira 编号无效。')
    if (key) doc.set('jiraId', key)
    else doc.delete('jiraId')
    if (previous?.jira && previous.jira !== key) {
      doc.delete('jiraUrl')
      doc.delete('jiraNote')
    }
  }
  const eol = source?.includes('\r\n') ? '\r\n' : '\n'
  const header = ('---\n' + doc.toString({ lineWidth: 0 }) + '---\n').replace(
    /\r?\n/g,
    eol,
  )
  const output =
    header +
    (previous &&
    body.replaceAll('\r\n', '\n') === previous.body.replaceAll('\r\n', '\n')
      ? previous.body
      : body.replace(/\r?\n/g, eol))
  readCase(path, output)
  return output
}

export function redirectReference(
  source: string,
  oldKey: string,
  newKey: string,
) {
  const { doc, body } = split(source)
  const refs = doc.get('relatedCases')
  if (refs == null) return source
  const keys = doc.toJS({ maxAliasCount: 20 }).relatedCases
  if (!Array.isArray(keys) || keys.some((k) => typeof k !== 'string'))
    throw new Error('关联用例格式有误。')
  if (!keys.includes(oldKey)) return source
  doc.set('relatedCases', [
    ...new Set(keys.map((key) => (key === oldKey ? newKey : key))),
  ])
  const header = '---\n' + doc.toString({ lineWidth: 0 }) + '---\n'
  return (
    (source.startsWith('\uFEFF') ? '\uFEFF' : '') +
    (source.includes('\r\n') ? header.replaceAll('\n', '\r\n') : header) +
    body
  )
}
