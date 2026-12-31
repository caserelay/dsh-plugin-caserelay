import { MessageError } from '@/shared/messages'
import { TranslationContext, useLocale } from '@/client/i18n'
import { useReportMonitor } from '@/client/hooks/useReportMonitor'
import { projectHome } from '@/client/router/routes'
import { MemoryRouter } from 'react-router'
import { workspaceActions } from '@/client/dsh/workspaces'
import { caseStore } from '@/client/dsh/cases'
import { useMemo, useSyncExternalStore } from 'react'
import { requestProject } from '@/client/dsh/project'
import type { SessionStore } from '@/client/dsh/session'
import { CaseRelayPanel } from '@/client/layouts/CaseRelayPanel'
import type { ClientContext, DirectorySlot } from '@/types/dsh/client'

export function createMainPanel(ctx: ClientContext, sessions: SessionStore) {
  const { subscribe, active, check, activity } = sessions
  const actions = workspaceActions(ctx)
  return function Main({ renderFactorySlot }: DirectorySlot) {
    const t = useLocale(ctx.locale)
    const id = useSyncExternalStore(subscribe, active)
    const cases = useMemo(
      () => (id ? caseStore(ctx, id, active) : undefined),
      [id],
    )
    const session = useMemo(() => (id ? check(id) : undefined), [id])
    const warning = useReportMonitor(session)
    return (
      <TranslationContext.Provider value={t}>
        <MemoryRouter
          key={id}
          initialEntries={[projectHome]}
          useTransitions={false}
        >
          {warning && <div role="alert">{t.message(warning)}</div>}
          <CaseRelayPanel
            renderFactorySlot={renderFactorySlot}
            actions={actions}
            cases={cases}
            available={Boolean(id)}
            request={async (command) => {
              if (!id || active() !== id)
                throw new MessageError('error.reselect')
              return requestProject(ctx, id, command)
            }}
            check={session}
            activity={activity}
          />
        </MemoryRouter>
      </TranslationContext.Provider>
    )
  }
}
