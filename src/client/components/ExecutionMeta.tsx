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
  const time = timestamp === undefined ? undefined : new Date(timestamp)
  return (
    <div className="execution-meta">
      <span>
        <IconGlobeOutlineRegular size={14} />
        {retest && '复测 · '}
        {environment} · {platform.toUpperCase() || '未指定平台'}
      </span>
      <span>
        <IconClockOutlineRegular size={14} />
        {time ? (
          <time dateTime={time.toISOString()}>
            {time.toLocaleString('zh-CN')}
          </time>
        ) : (
          '未执行'
        )}
      </span>
      {batch && <code title={batch.id}>#{batch.shortId}</code>}
    </div>
  )
}
