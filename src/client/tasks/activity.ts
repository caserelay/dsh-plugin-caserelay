import { observeToolResults } from '@/client/dsh/toolTurn'
import { readRun } from '@/client/dsh/probe'
import { currentRow } from '@/shared/jobs'
import type { CheckSession } from '@/types/execution'
import type { Dispatch } from '@/types/jobs'
import type { TaskQueue } from './queue'

// DSH 分开挂载主面板和侧栏。每个插件实例只共享执行状态，不另建任务队列。
export class TaskActivity {
  private listeners = new Set<() => void>()
  private current?: { sessionId: string; run?: Dispatch }

  snapshot = () => this.current
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private show(sessionId?: string, run?: Dispatch) {
    if (this.current?.sessionId === sessionId && this.current?.run === run)
      return
    this.current = sessionId ? { sessionId, run } : undefined
    this.listeners.forEach((listener) => listener())
  }

  track(queue: TaskQueue, sessionId: string) {
    const sync = () => {
      if (
        queue.snapshot().loading &&
        this.current?.run?.sessionId === sessionId
      )
        return
      this.show(queue.hasRunningTask() ? sessionId : undefined)
    }
    const off = queue.subscribe(sync)
    sync()
    return () => {
      off()
      if (this.current?.run) return
      const head = queue.runningJob()
      const run = head && currentRow(head)?.run
      this.show(run?.sessionId === sessionId ? sessionId : undefined, run)
    }
  }

  // 切回聊天后，只观察已发出的请求，不派发后续用例。
  watch(run: Dispatch, events: CheckSession['events']) {
    return observeToolResults(events, (entries) => {
      if (this.current?.run !== run) return true
      const answer = readRun(entries, run.id, undefined, run.requestId)
      if (!answer || answer.status === 'running') return
      this.show()
      return true
    })
  }
}
