import { MessageError } from '@/shared/messages'
export function validGroup(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[a-z0-9\p{Script=Han}]+(?:-[a-z0-9\p{Script=Han}]+)*$/u.test(value) &&
    !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(value)
  )
}

export function validRuleKey(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const parts = value.split('/')
  return (
    parts.length === 2 &&
    validGroup(parts[0]) &&
    /^RULE-(?!0000)(?:\d{4}|[1-9]\d{4,})$/.test(parts[1])
  )
}

export function readRuleKeys(value: unknown): string[] {
  if (value === undefined) return []
  if (!Array.isArray(value) || !value.every(validRuleKey))
    throw new MessageError('error.ruleRefs')
  if (new Set(value).size !== value.length)
    throw new MessageError('error.duplicateRule')
  return value
}
