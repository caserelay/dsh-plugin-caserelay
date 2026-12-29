import { StateDot } from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useState } from 'react'
import { observeSteps } from '@/client/dsh/stepProgress'
import type { LiveStepsProps } from '@/types/ui/stepEvidence'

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
