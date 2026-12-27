import { AgentTask } from '@/client/components/AgentTask'
import type { ConnectionPageProps } from '@/types/ui/execution'

export function ConnectionPage({ session, busy }: ConnectionPageProps) {
  return session ? (
    <AgentTask busy={busy} session={session} />
  ) : (
    <p>请先在 DSH 中打开项目会话。</p>
  )
}
