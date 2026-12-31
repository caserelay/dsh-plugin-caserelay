import {
  Button,
  IconChecklistOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'

interface ListEmptyStateProps {
  badge: ReactNode
  title: string
  description: string
  action: string
  onAction: () => void
}

export function ListEmptyState({
  badge,
  title,
  description,
  action,
  onAction,
}: ListEmptyStateProps) {
  return (
    <div className="list-empty">
      <div className="list-empty-icon" aria-hidden="true">
        <IconChecklistOutlineRegular size={34} />
        <span>{badge}</span>
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      <Button variant="primary" onClick={onAction}>
        {action}
      </Button>
    </div>
  )
}
