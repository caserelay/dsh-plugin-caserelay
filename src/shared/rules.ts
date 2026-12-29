import { parseDocument } from 'yaml'
import { validFolder } from '@/shared/cases'
import type { BusinessRule } from '@/types/cases'

export function ruleFolder(path: string) {
  return path.slice(0, path.lastIndexOf('/'))
}

export function rulePath(folder: string) {
  if (typeof folder !== 'string' || !validFolder(folder))
    throw new Error('业务规则目录无效。')
  return 'docs/rules/' + folder + '.md'
}

export function validRule(value: unknown): value is BusinessRule {
  const rule = value as BusinessRule | undefined
  return (
    typeof rule?.title === 'string' &&
    !!rule.title.trim() &&
    !/[\r\n]/.test(rule.title) &&
    typeof rule.body === 'string' &&
    !!rule.body.trim()
  )
}

function header(source: string) {
  const match =
    /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(source)
  if (!match) throw new Error('缺少业务规则 Frontmatter。')
  const doc = parseDocument(match[1])
  if (doc.errors.length || doc.warnings.length)
    throw new Error('业务规则 Frontmatter 格式有误。')
  return { doc, body: source.slice(match[0].length).trim() }
}

export function readRule(source: string): BusinessRule {
  const { doc, body } = header(source)
  const title = doc.get('title')
  if (typeof title !== 'string' || !validRule({ title, body }))
    throw new Error('请填写业务规则标题和正文。')
  return { title: title.trim(), body }
}

export function serializeRule(rule: BusinessRule, previous: string | null) {
  if (!validRule(rule)) throw new Error('请填写业务规则标题和正文。')
  const doc =
    previous === null ? parseDocument('title: ""') : header(previous).doc
  doc.set('title', rule.title.trim())
  const source =
    '---\n' +
    doc.toString({ lineWidth: 0 }) +
    '---\n\n' +
    rule.body.trim() +
    '\n'
  return source.replace(/\r?\n/g, previous?.includes('\r\n') ? '\r\n' : '\n')
}

export function sameRule(a?: BusinessRule, b?: BusinessRule) {
  return a?.title === b?.title && a?.body === b?.body
}
