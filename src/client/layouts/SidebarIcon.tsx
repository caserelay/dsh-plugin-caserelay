import type { LocaleService } from '@/types/dsh/client'
import { useLocale } from '@/client/i18n'
import logo from '../../../icon.svg'
import { useEffect, useSyncExternalStore } from 'react'
import type { SessionStore } from '@/client/dsh/session'
import type { SidebarIconProps } from '@/types/ui/project'

export function createSidebarIcon(
  { activity, active, subscribe, events }: SessionStore,
  locale: LocaleService,
) {
  return function SidebarIcon({ size }: SidebarIconProps) {
    const t = useLocale(locale)
    const sessionId = useSyncExternalStore(subscribe, active)
    const task = useSyncExternalStore(activity.subscribe, activity.snapshot)
    const running = task && task.sessionId === sessionId
    useEffect(() => {
      if (!running || !task.run) return
      const source = events(task.sessionId)
      if (source) return activity.watch(task.run, source)
    }, [task, running])
    return (
      <span
        style={{
          display: 'block',
          position: 'relative',
          width: size,
          height: size,
        }}
      >
        <img
          src={logo}
          width={size}
          height={size}
          alt=""
          style={{ display: 'block' }}
        />
        {running && (
          <span
            role="img"
            aria-label={t('nav.running')}
            title={t('nav.running')}
            style={{
              position: 'absolute',
              top: -1,
              right: -1,
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: 'var(--dsw-alias-state-error-primary, #ef4444)',
              boxShadow: '0 0 0 1px var(--dsw-alias-bg-layer-1, #fff)',
            }}
          />
        )}
      </span>
    )
  }
}
