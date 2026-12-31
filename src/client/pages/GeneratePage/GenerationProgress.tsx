import { useTranslation } from '@/client/i18n'
import {
  Button,
  IconCheckCircleFillRegular,
  IconClockOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useState } from 'react'
import type { DraftProgress } from '@/types/generation'

function ElapsedTime({ startedAt }: { startedAt: number }) {
  const t = useTranslation()
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000))
  const minutes = String(Math.floor(seconds / 60)).padStart(2, '0')
  return (
    <span role="timer">
      <IconClockOutlineRegular size={15} />
      {t('generate.elapsed')} {minutes}:{String(seconds % 60).padStart(2, '0')}
    </span>
  )
}

export function GenerationProgress({
  progress,
  stop,
}: {
  progress: DraftProgress
  stop?: () => void
}) {
  const t = useTranslation()
  const phases = [
    { id: 'prepare', label: t('generate.prepare') },
    { id: 'submit', label: t('generate.submit') },
    { id: 'generate', label: t('generate.drafting') },
    { id: 'review', label: t('generate.check') },
  ] as const
  const current = phases.findIndex(({ id }) => id === progress.phase)
  return (
    <footer className="generation-progress">
      <ol aria-label={t('generate.progress')}>
        {phases.map(({ id, label }, i) => (
          <li key={id} aria-current={i === current ? 'step' : undefined}>
            {i < current ? (
              <IconCheckCircleFillRegular size={16} aria-hidden />
            ) : (
              <span className="phase-dot" aria-hidden />
            )}
            {label}
          </li>
        ))}
      </ol>
      <div className="generation-controls">
        {progress.startedAt !== undefined && (
          <ElapsedTime startedAt={progress.startedAt} />
        )}
        {stop && (
          <Button
            variant="outline"
            size="sm"
            type="button"
            title={t('generate.stopHint')}
            onClick={stop}
          >
            {t('probe.stop')}
          </Button>
        )}
      </div>
      <div role="status">
        {t.message(progress.message)}
        {stop && ' ' + t('generate.continue')}
      </div>
    </footer>
  )
}
