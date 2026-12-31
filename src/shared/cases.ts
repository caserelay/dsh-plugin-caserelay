import { MessageError } from '@/shared/messages'
import { readRuleKeys } from '@/shared/rule-refs'
import { parseDocument, isSeq, Scalar } from 'yaml'
import type { CaseFields, CaseItem } from '@/types/cases'

export const jiraPattern = /^[A-Z][A-Z0-9_]*-\d+$/
export const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const caseFile = /^CASE-(?!0000)(?:\d{4}|[1-9]\d{4,})\.md$/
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
  if (!match) throw new MessageError('error.noMetadata')
  const doc = parseDocument(match[1])
  if (doc.errors.length || doc.warnings.length)
    throw new MessageError('error.metadata')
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
  if (!field(data?.title)) throw new MessageError('error.titleRequired')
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
    throw new MessageError('error.envPlatform')
  return {
    platforms: platformOptions.filter((v) => platforms.includes(v)),
    environments: environments.map((e) => e.trim()),
    path,
    source,
    body,
    title: field(data.title),
    rules: readRuleKeys(data.rules),
    summary: field(data.summary),
    category:
      field(data.category) || (kind === 'regression' ? a : 'unclassified'),
    tags: Array.isArray(data.tags)
      ? [...new Set<string>(data.tags.map(field).filter(Boolean))]
      : [],
    jira:
      kind === 'jira'
        ? a
        : jiraPattern.test(field(data.jiraId))
          ? field(data.jiraId)
          : '',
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
    throw new MessageError('error.titleTags')
  if (
    fields.platforms !== undefined &&
    (!Array.isArray(fields.platforms) ||
      !fields.platforms.length ||
      fields.platforms.some((p) => p !== 'pc' && p !== 'mb'))
  )
    throw new MessageError('error.platformChoice')
  const previous = source === null ? null : readCase(path, source)
  const doc = source === null ? parseDocument('{}') : split(source).doc
  if (!previous) {
    const map = doc.contents
    if (map && 'flow' in map) map.flow = false
    doc.set('title', title.trim())
    if (summary.trim()) doc.set('summary', summary)
    doc.set(
      'platforms',
      platformOptions.filter((p) => (fields.platforms ?? ['pc']).includes(p)),
    )
    if (category.trim()) doc.set('category', category.trim())
    if (tags.length) doc.set('tags', [...new Set(tags.map((t) => t.trim()))])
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
  if (previous)
    for (const key of ['title', 'summary', 'category', 'tags'] as const) {
      if (JSON.stringify(previous?.[key]) !== JSON.stringify(fields[key]))
        doc.set(key, fields[key])
    }
  if (fields.jiraId !== undefined) {
    const key = fields.jiraId
    if (typeof key !== 'string' || (key && !jiraPattern.test(key)))
      throw new MessageError('error.issueKey')
    if (key) doc.set('jiraId', key)
    else doc.delete('jiraId')
    if (previous?.jira && previous.jira !== key) {
      doc.delete('jiraUrl')
      doc.delete('jiraNote')
    }
  }
  if (fields.rules !== undefined) {
    const keys = readRuleKeys(fields.rules)
    if (keys.length) doc.set('rules', keys)
    else doc.delete('rules')
  }
  for (const key of ['platforms', 'tags', 'rules', 'relatedCases']) {
    const value = doc.get(key)
    const node = Array.isArray(value) ? doc.createNode(value) : value
    if (isSeq(node)) {
      node.flow = true
      if (node !== value) doc.set(key, node)
    }
  }
  if (!previous) {
    const date = new Scalar(doc.get('createdAt'))
    date.type = Scalar.QUOTE_SINGLE
    doc.set('createdAt', date)
  }
  const eol = source?.includes('\r\n') ? '\r\n' : '\n'
  const header = (
    '---\n' +
    doc.toString({ lineWidth: 0, flowCollectionPadding: false }) +
    '---\n'
  ).replace(/\r?\n/g, eol)
  const output =
    header +
    (previous &&
    body.replaceAll('\r\n', '\n') === previous.body.replaceAll('\r\n', '\n')
      ? previous.body
      : (previous ? body : '\n' + body.trim() + '\n').replace(/\r?\n/g, eol))
  readCase(path, output)
  return output
}

export function redirectReference(
  source: string,
  oldKeys: ReadonlySet<string>,
  newKey: string,
  field: 'relatedCases' | 'rules' = 'relatedCases',
) {
  const { doc, body } = split(source)
  const refs = doc.get(field)
  if (refs == null) return source
  const keys = doc.toJS({ maxAliasCount: 20 })[field]
  if (!Array.isArray(keys) || keys.some((k) => typeof k !== 'string'))
    throw new MessageError('error.formatField', { value: field })
  if (!keys.some((key) => oldKeys.has(key))) return source
  const next = newKey
    ? [...new Set(keys.map((key) => (oldKeys.has(key) ? newKey : key)))]
    : keys.filter((key) => !oldKeys.has(key))
  if (next.length) doc.set(field, next)
  else doc.delete(field)
  const header = '---\n' + doc.toString({ lineWidth: 0 }) + '---\n'
  return (
    (source.startsWith('\uFEFF') ? '\uFEFF' : '') +
    (source.includes('\r\n') ? header.replaceAll('\n', '\r\n') : header) +
    body
  )
}
