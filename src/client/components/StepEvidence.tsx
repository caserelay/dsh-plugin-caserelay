import { observeSteps } from '@/client/dsh/stepProgress'
import { Screenshot } from '@/client/components/Screenshot'
import { Button, StateDot } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState, useEffect } from 'react'
import type {
  LiveStepsProps,
  PictureProps,
  StepGalleryProps,
} from '@/types/ui/execution'

export function LiveSteps({
  session,
  task,
  id,
  started,
  label,
}: LiveStepsProps) {
  const [seconds, tick] = useState(0)
  const [steps, setSteps] = useState<number[]>([])
  const [error, setError] = useState(false)
  useEffect(() => {
    setSteps([])
    setError(false)
    const clock = setInterval(
      () => tick(Math.floor((Date.now() - started) / 1000)),
      1000,
    )
    const stop = observeSteps(
      session,
      id,
      task.count,
      (files) => {
        setSteps(files)
        setError(false)
      },
      () => setError(true),
    )
    return () => {
      clearInterval(clock)
      stop()
    }
  }, [session, id, started, task.count])
  const latest = steps.at(-1)
  return (
    <div className="live-steps">
      <div>
        <StateDot state="ongoing" />
        <strong>{label}</strong>
        <span>
          已用 {Math.floor(seconds / 60)} 分 {seconds % 60} 秒
        </span>
      </div>
      <progress
        max={task.count}
        value={steps.length}
        aria-label="步骤截图进度"
      />
      <div role="status">
        已收到 {steps.length} / {task.count} 张步骤截图
      </div>
      {error
        ? '暂时无法读取进度，正在重试'
        : steps.length === task.count
          ? '截图已齐，等待最终核验'
          : latest
            ? '最近收到第 ' +
              latest +
              ' 步截图 · ' +
              (task.actions?.[latest - 1] || '')
            : '等待第一步截图'}
    </div>
  )
}

function Picture({ session, id, step, onOpen }: PictureProps) {
  const [src, setSrc] = useState('')
  const [error, setError] = useState(false)
  useEffect(() => {
    let disposed = false
    let url = ''
    session.screenshot(id, step).then(
      (blob) => {
        if (!disposed) {
          url = URL.createObjectURL(blob)
          setSrc(url)
        }
      },
      () => {
        if (!disposed) setError(true)
      },
    )
    return () => {
      disposed = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [session, id, step])
  if (error) return <p>截图已不可用</p>
  if (!src) return <p>读取截图…</p>
  return (
    <figure>
      <Screenshot
        src={src}
        alt={'第 ' + step + ' 步截图'}
        onError={() => setError(true)}
        onOpen={onOpen}
      />
      <figcaption>
        <a href={src} download={id + '-' + step + '.png'}>
          下载第 {step} 步截图
        </a>
      </figcaption>
    </figure>
  )
}

export function StepGallery({
  session,
  id,
  task,
  available,
  text,
}: StepGalleryProps) {
  const [playing, play] = useState(false)
  const [choice, select] = useState(1)
  const step = available.includes(choice) ? choice : available[0]
  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => {
      const next = available[available.indexOf(step) + 1]
      if (next) select(next)
      else play(false)
    }, 2000)
    return () => clearTimeout(timer)
  }, [playing, step, available])
  if (!step) return null
  const observation = text
    .split('\n')
    .find((line) => line.startsWith(step + '. '))
  return (
    <section className="step-gallery">
      <strong>
        步骤截图 · {available.length} / {task.count}
      </strong>
      <div className="batch-tools">
        {available.length > 1 && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              if (!playing && step === available.at(-1)) select(available[0])
              play(!playing)
            }}
          >
            {playing ? '暂停回放' : '播放截图'}
          </Button>
        )}
        {Array.from({ length: task.count }, (_, i) => i + 1).map((n) => (
          <Button
            size="sm"
            key={n}
            disabled={!available.includes(n)}
            aria-pressed={step === n}
            variant={step === n ? 'primary' : 'outline'}
            onClick={() => select(n)}
          >
            第 {n} 步
          </Button>
        ))}
      </div>
      <b>{task.actions?.[step - 1]}</b>
      {task.expected && <p>预期：{task.expected[step - 1]}</p>}
      {observation && <p>{observation}</p>}
      <Picture
        onOpen={() => play(false)}
        key={id + step}
        session={session}
        id={id}
        step={step}
      />
    </section>
  )
}
