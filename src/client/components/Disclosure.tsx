import {
  DisclosureRow,
  IconChevronDownOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import type { DisclosureProps } from '@/types/ui/common'

export function Disclosure({
  title,
  icon,
  children,
  disabled = false,
  defaultOpen = false,
}: DisclosureProps) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <DisclosureRow
      className="case-disclosure"
      rowClassName="case-disclosure-row"
      titleClassName="case-disclosure-title"
      title={title}
      icon={icon ?? <IconChevronDownOutlineRegular />}
      open={!disabled && open}
      expandable={!disabled}
      expandOnRowClick={!disabled}
      onToggle={() => setOpen(!open)}
    >
      {children}
    </DisclosureRow>
  )
}
