import { MessageError } from '@/shared/messages'
import { parseDocument } from 'yaml'
import { validRuleKey } from '@/shared/rule-refs'
import type { BusinessRule, RuleFile, RuleMap } from '@/types/cases'

export function resolveRules(
  keys: string[],
  library: RuleFile[],
): RuleMap | undefined {
  if (!keys.length) return
  const rules: RuleMap = {}
  for (const key of keys) {
    const file = library.find((r) => r.key === key)
    if (!file) throw new MessageError('error.unreadableRule', { value: key })
    rules[key] = { title: file.title, body: file.body }
  }
  return rules
}

export function ruleFolder(path: string) {
  return path.slice(0, path.lastIndexOf('/'))
}

export function rulePath(folder: string) {
  if (!validRuleKey(folder)) throw new MessageError('error.rulePath')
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
  if (!match) throw new MessageError('error.missingRuleMeta')
  const doc = parseDocument(match[1])
  if (doc.errors.length || doc.warnings.length)
    throw new MessageError('error.ruleFrontmatter')
  return { doc, body: source.slice(match[0].length).trim() }
}

export function readRule(source: string): BusinessRule {
  const { doc, body } = header(source)
  const title = doc.get('title')
  if (typeof title !== 'string' || !validRule({ title, body }))
    throw new MessageError('error.ruleRequiredFields')
  return { title: title.trim(), body }
}

export function serializeRule(rule: BusinessRule, previous: string | null) {
  if (!validRule(rule)) throw new MessageError('error.ruleRequiredFields')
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
export function sameRules(a?: RuleMap, b?: RuleMap) {
  const keys = Object.keys(a ?? {}),
    other = Object.keys(b ?? {})
  return (
    keys.length === other.length &&
    keys.every((key, i) => key === other[i] && sameRule(a?.[key], b?.[key]))
  )
}

export function mergeRules(defaults?: RuleMap, extra?: RuleMap) {
  if (!extra) return defaults
  return { ...defaults, ...extra }
}
