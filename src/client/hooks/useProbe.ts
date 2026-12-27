import { useEffect, useState } from 'react'
import { readRun, type ProbeResult } from '../dsh/probe'
import type { CheckSession } from '../dsh/session'

export type Status =
  ProbeResult['status'] | 'sending' | 'queued' | 'loading' | 'timeout'
interface Run {
  id: string
  started: number
}
function restore(key: string): Run | undefined {
  const saved = sessionStorage.getItem(key)
  if (!saved) return
  const [id, time] = saved.split(':')
  if (/^[a-f0-9-]{36}$/.test(id) && Number.isFinite(Number(time)))
    return { id, started: Number(time) }
}

export function useProbe(session: CheckSession) {
  const key = 'caserelay:probe:' + session.sessionId
  const [run, setRun] = useState(() => restore(key))
  const [result, setResult] = useState<{ status: Status; text: string }>()
  const [preview, setPreview] = useState('')
  const [warning, setWarning] = useState('')
  const [retry, setRetry] = useState(0)
  const { events, screenshot } = session

  async function start() {
    const id = crypto.randomUUID()
    const started = Date.now()
    setPreview('')
    setWarning('')
    setResult({ status: 'sending', text: '' })
    setRun({ id, started })
    sessionStorage.setItem(key, id + ':' + started)
    try {
      await session.send(id)
      setResult((current) =>
        current?.status === 'sending'
          ? { status: 'queued', text: '已提交，等待 Agent 接收。' }
          : current,
      )
    } catch (error) {
      if (sessionStorage.getItem(key) !== id + ':' + started) return
      sessionStorage.removeItem(key)
      setRun(undefined)
      setResult({
        status: 'failed',
        text: error instanceof Error ? error.message : '发送失败。',
      })
    }
  }

  useEffect(() => {
    if (!run) return
    const { id, started } = run
    let disposed = false
    let url = ''
    let done = false
    const timer = setTimeout(
      () => {
        if (!done)
          setResult({
            status: 'timeout',
            text: '尚未收到结果。请在会话中检查排队或授权状态，任务可能仍在执行。',
          })
      },
      Math.max(0, started + 5 * 60_000 - Date.now()),
    )
    async function finish(answer: ProbeResult) {
      setResult({ status: 'loading', text: answer.text })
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
        setWarning(error instanceof Error ? error.message : '截图读取失败。')
      }
    }
    function update() {
      if (done) return
      const answer = readRun(events.getSnapshot().entries, id)
      if (!answer || answer.status === 'running') {
        const status = answer ? 'running' : 'queued'
        setResult((current) =>
          (!answer && current?.status === 'sending') ||
          current?.status === status ||
          current?.status === 'timeout'
            ? current
            : { status, text: answer?.text || '已提交，等待 Agent 接收。' },
        )
        return
      }
      done = true
      clearTimeout(timer)
      if (answer.status === 'cancelled') setResult(answer)
      else void finish(answer)
    }
    const off = events.subscribe(() => {
      if (done) return
      const change = events.getSnapshot().change
      if (
        change?.kind === 'append' &&
        change.entries?.every(
          (entry) => entry.event.type === 'assistant/live-chunk',
        )
      )
        return
      update()
    })
    update()
    return () => {
      disposed = true
      off()
      clearTimeout(timer)
      if (url) URL.revokeObjectURL(url)
    }
  }, [events, run, screenshot, retry])

  const pending =
    result &&
    ['sending', 'queued', 'running', 'loading'].includes(result.status)

  function reload() {
    setWarning('')
    setRetry((n) => n + 1)
  }
  return { start, pending, result, warning, preview, run, reload }
}
