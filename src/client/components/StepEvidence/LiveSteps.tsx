import { useTranslation } from '@/client/i18n'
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
  const t = useTranslation()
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
          {t('steps.elapsed', {
            min: Math.floor(seconds / 60),
            sec: seconds % 60,
          })}
        </span>
      </div>
      <progress
        max={task.count}
        value={steps.length}
        aria-label={t('steps.progress')}
      />
      <div role="status">
        {t('steps.progressCount', { count: steps.length, total: task.count })}
      </div>
      {error
        ? t('steps.progressError')
        : steps.length === task.count
          ? t('steps.received')
          : latest
            ? t('steps.latest', {
                step: latest,
                action: task.actions?.[latest - 1] || '',
              })
            : t('steps.waiting')}
    </div>
  )
}
