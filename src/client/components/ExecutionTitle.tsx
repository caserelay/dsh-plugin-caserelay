import { originalText } from '@/shared/messages'
import { executionScope, useTranslation } from '@/client/i18n'
import { Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { formatBatchTitle } from '@/client/utils/batch'
import type { ReactNode } from 'react'

interface ExecutionTitleProps {
  title: string
  hint?: string
  children?: ReactNode
}

export function ExecutionTitle({ title, hint, children }: ExecutionTitleProps) {
  const t = useTranslation()
  const text = formatBatchTitle(title)
  const badge = executionScope(text)
  return (
    <h3 className="execution-title" title={hint}>
      {badge && (
        <Tag className="execution-scope" tone="info">
          {t(badge)}
        </Tag>
      )}
      {children ??
        (badge
          ? text.slice(originalText(badge).length).trimStart()
          : t.batch(text))}
    </h3>
  )
}
