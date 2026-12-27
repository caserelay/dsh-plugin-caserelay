import type { CheckSession } from '@/types/execution'

// DSH determines the watch target type when opening the stream. Wait for
// the task directory to exist so the watcher also sees its children.
export function observeSteps(
  session: Pick<CheckSession, 'steps' | 'watchSteps'>,
  id: string,
  count: number,
  onSteps: (steps: number[]) => void,
  onError: () => void,
) {
  const controller = new AbortController()
  const { signal } = controller
  let timer: ReturnType<typeof setTimeout> | undefined
  let watching = false
  let reading = false
  let pending = false

  function retry() {
    if (!signal.aborted && !timer) timer = setTimeout(refresh, 2000)
  }

  async function watch() {
    watching = true
    try {
      // Both ready and change invalidate the listing, including on reconnect.
      await session.watchSteps(id, refresh, signal)
    } catch {
      // Older hosts and interrupted streams fall back to listing the directory.
    } finally {
      watching = false
      retry()
    }
  }

  async function refresh() {
    if (signal.aborted) return
    clearTimeout(timer)
    timer = undefined
    if (reading) {
      pending = true
      return
    }
    reading = true
    try {
      const files = await session.steps(id, count)
      if (signal.aborted) return
      onSteps(files ?? [])
      if (!files) retry()
      else if (!watching) void watch()
    } catch {
      if (!signal.aborted) onError()
      retry()
    } finally {
      reading = false
      if (pending) {
        pending = false
        void refresh()
      }
    }
  }
  void refresh()
  return () => {
    clearTimeout(timer)
    controller.abort()
  }
}
