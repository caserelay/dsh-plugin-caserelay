import { msg, MessageError } from '@/shared/messages'
import { browserReady, type BrowserDependencies } from '@/shared/dependencies'

const unavailable: BrowserDependencies = { skill: 'unknown', cli: 'unknown' }

export class DependencyError extends MessageError {}

export function dependencyStore(read: () => Promise<string | undefined>) {
  const listeners = new Set<() => void>()
  let state: {
    result?: BrowserDependencies
    pending: boolean
    dialog: boolean
  } = {
    pending: false,
    dialog: false,
  }
  let request: Promise<BrowserDependencies> | undefined
  let checkedAt = 0
  function update(changes: Partial<typeof state>) {
    state = { ...state, ...changes }
    listeners.forEach((fn) => fn())
  }
  async function inspect(): Promise<BrowserDependencies> {
    try {
      const result = JSON.parse((await read()) ?? '')
      if (
        !['ready', 'disabled', 'missing', 'unknown'].includes(result.skill) ||
        !['ready', 'missing', 'unknown'].includes(result.cli)
      )
        return unavailable
      return result
    } catch {
      return unavailable
    }
  }
  function refresh() {
    if (request) return request
    request = inspect().then((result) => {
      request = undefined
      checkedAt = Date.now()
      update({ result, pending: false })
      return result
    })
    update({ pending: true })
    return request
  }
  return {
    subscribe(fn: () => void) {
      listeners.add(fn)
      return () => {
        listeners.delete(fn)
      }
    },
    snapshot: () => state,
    close: () => update({ dialog: false }),
    refresh,
    async requireReady(dispatch = false) {
      // 新建任务后通常马上派发首条。仅在紧接着的派发复用成功结果。
      if (
        dispatch &&
        !request &&
        state.result &&
        browserReady(state.result) &&
        Date.now() - checkedAt < 2000
      )
        return
      const result = await refresh()
      if (browserReady(result)) return
      update({ dialog: true })
      const reason =
        result.skill === 'missing'
          ? msg('error.skillMissing')
          : result.skill === 'disabled'
            ? msg('error.skillHidden')
            : result.cli === 'missing'
              ? msg('error.cliMissing')
              : msg('error.dependencies')
      throw new DependencyError('notice.dependency', { reason })
    },
  }
}
