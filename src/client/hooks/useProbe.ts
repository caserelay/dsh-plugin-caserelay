import { errorNotice, msg, type Notice } from '@/shared/messages'
import { observeToolResults } from '@/client/dsh/toolTurn'
import { recordResult } from '@/client/dsh/record'
import { acceptancePrompt } from '@/client/dsh/acceptance'
import { probePrompt, readRun } from '@/client/dsh/probe'
import { useEffect, useRef, useState } from 'react'
import type {
  Acceptance,
  CheckSession,
  ProbeResult,
  ProbeRun,
  ProbeState,
} from '@/types/execution'

function restore(key: string): ProbeRun | undefined {
  const saved = sessionStorage.getItem(key)
  if (!saved) return
  const [token, requestId] = saved.split(':rpc:')
  const [id, time, mode, batch, total] = token.split(':')
  if (/^[a-f0-9-]{36}$/.test(id) && Number.isFinite(Number(time)))
    return {
      id,
      started: Number(time),
      requestId,
      steps: mode === 'steps',
      batch,
      total: Number(total) || 1,
    }
}

export function useProbe(
  session: CheckSession,
  task?: Acceptance,
  fresh = false,
) {
  const key = task
    ? 'caserelay:case:' +
      JSON.stringify([
        session.sessionId,
        task.path,
        task.version,
        task.environment.name,
        task.environment.origin,
        task.environment.version,
        task.platform,
        task.count,
      ])
    : 'caserelay:probe:' + session.sessionId
  const count = task?.count
  const [run, setRun] = useState(() => (fresh ? undefined : restore(key)))
  const [result, setResult] = useState<ProbeState>()
  const [available, setAvailable] = useState<number[]>([])
  const [preview, setPreview] = useState('')
  const [warning, setWarning] = useState<Notice>('')
  const [slow, setSlow] = useState(false)
  const [retry, setRetry] = useState(0)
  const { events, screenshot } = session

  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  async function start() {
    const id = crypto.randomUUID()
    const started = Date.now()
    setSlow(false)
    setAvailable([])
    setPreview('')
    setWarning('')
    setResult({ status: 'sending', text: '' })
    sessionStorage.removeItem(key)
    setRun(undefined)
    let token =
      id +
      ':' +
      started +
      (task
        ? ':steps:' + (task.batch?.id ?? id) + ':' + (task.batch?.total ?? 1)
        : '')
    try {
      await session.dependencies.requireReady()
      if (!mounted.current) return
      await session.send(
        task ? acceptancePrompt(id, task) : probePrompt(id),
        task,
        (requestId) => {
          token += ':rpc:' + requestId
          sessionStorage.setItem(key, token)
          const next = {
            id,
            started,
            requestId,
            steps: !!task,
            batch: task?.batch?.id,
            total: task?.batch?.total,
          }
          if (mounted.current) setRun(next)
          else if (task) session.reports.wait({ ...next, task })
        },
      )
      setResult((current) =>
        current?.status === 'sending'
          ? { status: 'queued', text: '', notice: msg('status.submitted') }
          : current,
      )
    } catch (error) {
      session.reports.waiting.delete(id)
      if (sessionStorage.getItem(key) === token) sessionStorage.removeItem(key)
      setRun(undefined)
      setResult({
        status: 'error',
        text: '',
        notice: errorNotice(error, 'error.sendFailed'),
      })
    }
  }

  const detached = result?.status === 'detached'
  useEffect(() => {
    if (run) session.reports.waiting.delete(run.id)
    if (!run || detached) return
    const { id, started } = run
    let disposed = false
    let url = ''
    let done = false
    // Elapsed time alone cannot tell us whether the Agent has stopped.
    const reminder = setTimeout(
      () => setSlow(true),
      Math.max(0, started + 5 * 60_000 - Date.now()),
    )
    async function finish(answer: ProbeResult) {
      setResult({ status: 'loading', text: answer.text, notice: answer.notice })
      if (count && run?.steps) {
        if (!task) return
        const { available, warning, status } = await recordResult(
          session,
          { ...run, task },
          answer,
        )
        if (disposed) return
        setAvailable(available)
        setWarning(warning)
        setResult({ ...answer, status })
        return
      }
      try {
        const image = await screenshot(id)
        if (disposed) return
        url = URL.createObjectURL(image)
        const test = new Image()
        test.src = url
        await test.decode()
        if (disposed) return
        setPreview(url)
        setResult(answer)
      } catch (error) {
        if (disposed) return
        setResult({
          ...answer,
          status: answer.status === 'passed' ? 'unknown' : answer.status,
        })
        setWarning(errorNotice(error, 'error.screenshot'))
      }
    }
    const off = observeToolResults(events, (entries) => {
      const answer = readRun(entries, id, count, run.requestId)
      if (!answer || answer.status === 'running') {
        const status = answer ? 'running' : 'queued'
        setResult((current) =>
          (!answer && current?.status === 'sending') ||
          current?.status === status ||
          current?.status === 'detached'
            ? current
            : {
                status,
                text: answer?.text || '',
                notice: answer?.notice ?? msg('status.submitted'),
              },
        )
        return
      }
      done = true
      clearTimeout(reminder)
      if (answer.status === 'cancelled' && !run?.steps) setResult(answer)
      else void finish(answer)
      return true
    })
    return () => {
      if (
        !done &&
        task &&
        run.steps &&
        sessionStorage.getItem(key)?.startsWith(id + ':')
      )
        session.reports.wait({ ...run, task })
      disposed = true
      off()
      clearTimeout(reminder)
      if (url) URL.revokeObjectURL(url)
    }
  }, [events, run, screenshot, retry, count, detached])

  const pending =
    result &&
    ['sending', 'queued', 'running', 'loading'].includes(result.status)

  function detach() {
    setResult({
      status: 'detached',
      text: '',
      notice: msg('probe.detached'),
    })
  }
  function reload() {
    if (detached)
      setResult({
        status: 'queued',
        text: '',
        notice: msg('probe.checkResult'),
      })
    setWarning('')
    setRetry((n) => n + 1)
  }
  return {
    slow: slow && pending && result?.status !== 'loading',
    detach,
    available,
    start,
    pending,
    result,
    warning,
    preview,
    run,
    reload,
  }
}
