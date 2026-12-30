import { Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { formatBatchTitle } from '@/client/utils/batch'
import type { ReactNode } from 'react'

interface ExecutionTitleProps {
  title: string
  hint?: string
  children?: ReactNode
}

export function ExecutionTitle({ title, hint, children }: ExecutionTitleProps) {
  const text = formatBatchTitle(title)
  const badge = text.match(
    /^(整单执行|整组执行|单条执行|单条复测|批量执行|重新执行|批次)(?=\s|$)/,
  )?.[0]
  return (
    <h3 className="execution-title" title={hint}>
      {badge && (
        <Tag className="execution-scope" tone="info">
          {badge}
        </Tag>
      )}
      {children ?? (badge ? text.slice(badge.length).trimStart() : text)}
    </h3>
  )
}
