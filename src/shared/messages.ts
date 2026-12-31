import zhLocale from '../../locale/zh.json' with { type: 'json' }
import enLocale from '../../locale/en.json' with { type: 'json' }

export type MessageKey = keyof typeof zhLocale.ui | keyof typeof enLocale.ui
export const dictionaries = {
  zh: zhLocale.ui,
  en: enLocale.ui,
} satisfies Record<'zh' | 'en', Record<MessageKey, string>>

type Params = Record<string, string | number | SystemMessage>
export type SystemMessage = { key: MessageKey; params?: Params }
// Strings are opaque values such as file names, external diagnostics or user input.
export type Notice = string | SystemMessage
export function msg(key: MessageKey, params?: Params): SystemMessage {
  return params ? { key, params } : { key }
}

export function isNotice(value: unknown, depth = 0): value is Notice {
  if (typeof value === 'string') return true
  if (!value || typeof value !== 'object' || depth >= 8) return false
  const { key, params } = value as SystemMessage
  return (
    typeof key === 'string' &&
    Object.hasOwn(dictionaries.zh, key) &&
    Array.from(dictionaries.zh[key].matchAll(/\{(\w+)\}/g)).every(
      ([, name]) => params && Object.hasOwn(params, name),
    ) &&
    (params === undefined ||
      (!!params &&
        typeof params === 'object' &&
        !Array.isArray(params) &&
        Object.values(params).every(
          (v) => typeof v === 'number' || isNotice(v, depth + 1),
        )))
  )
}

type Translate = (key: MessageKey, params?: Record<string, unknown>) => string

// The host command API and archived reports require plain text.
export function dictionaryText(language: keyof typeof dictionaries): Translate {
  return (key, params) =>
    dictionaries[language][key].replace(/\{(\w+)\}/g, (token, name) =>
      String(params?.[name] ?? token),
    )
}
export const originalText = dictionaryText('zh')

export function renderNotice(
  value: Notice,
  translate: Translate = originalText,
): string {
  if (typeof value === 'string') return value
  const { key, params } = value
  if (!params) return translate(key)
  return translate(
    key,
    Object.fromEntries(
      Object.entries(params).map(([name, v]) => [
        name,
        typeof v === 'object' ? renderNotice(v, translate) : v,
      ]),
    ),
  )
}

export class MessageError extends Error {
  readonly notice: SystemMessage
  constructor(
    key: MessageKey | SystemMessage,
    params?: Params,
    options?: ErrorOptions,
  ) {
    const notice = typeof key === 'string' ? msg(key, params) : key
    super(renderNotice(notice), options)
    this.notice = notice
  }
}

export function errorNotice(error: unknown, fallback: MessageKey): Notice {
  if (error instanceof MessageError) return error.notice
  return error instanceof Error && error.message ? error.message : msg(fallback)
}
