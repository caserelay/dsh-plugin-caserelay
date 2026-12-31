import { useTranslation } from '@/client/i18n'
import {
  IconClockOutlineRegular,
  IconGlobeOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'

interface ExecutionMetaProps {
  environment: string
  platform: string
  timestamp: number | undefined
  batch?: { id: string; shortId: string }
  retest?: boolean
}

export function ExecutionMeta({
  environment,
  platform,
  timestamp,
  batch,
  retest,
}: ExecutionMetaProps) {
  const t = useTranslation()
  const time = timestamp === undefined ? undefined : new Date(timestamp)
  return (
    <div className="execution-meta">
      <span>
        <IconGlobeOutlineRegular size={14} />
        {retest && t('run.retestPrefix') + ' '}
        {environment} · {platform.toUpperCase() || t('platform.unspecified')}
      </span>
      <span>
        <IconClockOutlineRegular size={14} />
        {time ? (
          <time dateTime={time.toISOString()}>
            {time.toLocaleString(t.locale)}
          </time>
        ) : (
          t('status.notRun')
        )}
      </span>
      {batch && <code title={batch.id}>#{batch.shortId}</code>}
    </div>
  )
}
