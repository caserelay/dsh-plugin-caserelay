import { msg, type Notice } from '@/shared/messages'
import { observeToolResults } from '@/client/dsh/toolTurn'
import { useEffect, useState } from 'react'
import { readRun } from '@/client/dsh/probe'
import { recordResult } from '@/client/dsh/record'
import type { CheckSession } from '@/types/execution'

// Only take over unfinished cases whose detail view has unmounted.
export function useReportMonitor(session?: CheckSession) {
  const [warning, setWarning] = useState<Notice>('')
  useEffect(() => {
    setWarning('')
    if (!session) return
    const { events, reports } = session
    let disposed = false
    const refresh = (entries = events.getSnapshot().entries) => {
      for (const [id, run] of reports.waiting) {
        const answer = readRun(entries, id, run.task.count, run.requestId)
        if (!answer || answer.status === 'running') continue
        reports.waiting.delete(id)
        void recordResult(session, run, answer).then((result) => {
          if (!disposed && result.warning)
            setWarning(
              msg('notice.context', {
                context: run.task.path,
                reason: result.warning,
              }),
            )
        })
      }
    }
    const off = observeToolResults(events, refresh)
    const offWaiting = reports.onWaiting(refresh)
    return () => {
      disposed = true
      offWaiting()
      off()
    }
  }, [session])
  return warning
}
