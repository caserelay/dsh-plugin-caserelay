import { useMemo, useSyncExternalStore } from 'react'
import type { Context } from '../dsh/context'
import { requestProject } from '../dsh/project'
import { createSessionStore } from '../dsh/session'
import { CaseRelayPanel } from './CaseRelayPanel'

export function createMainPanel(ctx: Context) {
  const { subscribe, active, check } = createSessionStore(ctx)
  return function Main() {
    const id = useSyncExternalStore(subscribe, active)
    const session = useMemo(() => (id ? check(id) : undefined), [id])
    return (
      <CaseRelayPanel
        key={id}
        available={Boolean(id)}
        request={async (command) => {
          if (!id || active() !== id) throw new Error('请重新选择工作区。')
          return requestProject(ctx, id, command)
        }}
        check={session}
      />
    )
  }
}
