import type { Report } from '@/types/reports'
import type { LocaleService } from '@/types/dsh/client'
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from 'react'
import {
  dictionaries,
  renderNotice,
  type Notice,
  type MessageKey,
} from '@/shared/messages'
export { dictionaries, type MessageKey } from '@/shared/messages'

const zh = dictionaries.zh
const scopes = [
  'run.issueBadge',
  'run.groupBadge',
  'run.single',
  'run.singleRetest',
  'run.batch',
  'run.rerun',
  'run.batchId',
  'run.issueAction',
  'run.groupAction',
] as const
export function executionScope(title: string) {
  return scopes.find(
    (key) => title === zh[key] || title.startsWith(zh[key] + ' '),
  )
}

// Only persisted task notes and plugin report diagnostics predate structured messages.
const storedKeys = (Object.keys(zh) as MessageKey[]).filter(
  (key) => /^(error|task|status)\./.test(key) && !zh[key].includes('{'),
)
const stored = new Map(storedKeys.map((key) => [zh[key], key]))
const sections = new Map(
  (Object.keys(zh) as MessageKey[])
    .filter((key) => key.startsWith('section.'))
    .map((key) => [zh[key], key]),
)

export function createTranslator(
  locale: LocaleService,
  active = locale.getSnapshot().active,
) {
  const translate = locale.bind('caserelay')
  const chinese = active === 'zh'
  const t = (key: MessageKey, params?: Record<string, unknown>) =>
    translate(key, params)
  function message(value?: Notice | Notice[]) {
    if (Array.isArray(value))
      return value.map((item) => renderNotice(item, t)).join('\n')
    return value ? renderNotice(value, t) : ''
  }
  function record(value?: Notice, depth = 0): string {
    if (typeof value !== 'string' || chinese || depth >= 8)
      return message(value)
    const key = stored.get(value)
    if (key) return t(key)
    const parts = /^(.+?\.md)( · | )(.+)$/s.exec(value)
    if (parts) return parts[1] + parts[2] + record(parts[3], depth + 1)
    if (value.endsWith(zh['error.checkDependencies']))
      return t('notice.dependency', {
        reason: record(
          value.slice(0, -zh['error.checkDependencies'].length),
          depth + 1,
        ),
      })
    if (value.endsWith(' ' + zh['task.uncertain']))
      return t('notice.uncertain', {
        reason: record(
          value.slice(0, -zh['task.uncertain'].length - 1),
          depth + 1,
        ),
      })
    return value
  }
  function outcome(report: Pick<Report, 'status' | 'preconditionBlocked'>) {
    if (report.preconditionBlocked) return t('status.precondition')
    if (report.status === 'cancelled') return t('status.interrupted')
    return t(`status.${report.status}`)
  }
  function section(heading: string) {
    const key = sections.get(heading)
    return key ? t(key) : heading
  }
  function batch(value: string): string {
    if (chinese) return value
    const prefix = zh['retest.start'] + ' · '
    if (value.startsWith(prefix))
      return t('notice.retest', { title: batch(value.slice(prefix.length)) })
    const scope = executionScope(value)
    if (scope) return t(scope) + value.slice(zh[scope].length)
    const suffix = ' · ' + zh['run.saved']
    return value.endsWith(suffix)
      ? t('notice.savedCases', { folder: value.slice(0, -suffix.length) })
      : value
  }
  return Object.assign(t, {
    locale: chinese ? 'zh-CN' : 'en-US',
    updatedAt: new Intl.DateTimeFormat(chinese ? 'zh-CN' : 'en-US', {
      dateStyle: 'short',
      timeStyle: 'medium',
      timeZone: 'Asia/Shanghai',
      hour12: false,
    }),
    message,
    record,
    section,
    outcome,
    batch,
  })
}
export type Translate = ReturnType<typeof createTranslator>
export const TranslationContext = createContext<Translate | null>(null)

export function useLocale(service: LocaleService) {
  const subscribe = useCallback(
    (notify: () => void) => service.subscribe(notify),
    [service],
  )
  const active = useSyncExternalStore(
    subscribe,
    () => service.getSnapshot().active,
  )
  return useMemo(() => createTranslator(service, active), [service, active])
}

export function useTranslation() {
  const t = useContext(TranslationContext)
  if (!t) throw new Error('CaseRelay locale provider missing')
  return t
}
