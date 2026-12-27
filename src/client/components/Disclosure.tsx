import {
  DisclosureRow,
  IconChevronDownOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import type { DisclosureProps } from '@/types/ui/common'

export function Disclosure({ title, icon, children }: DisclosureProps) {
  const [open, setOpen] = useState(false)
  return (
    <DisclosureRow
      className="case-disclosure"
      title={title}
      icon={icon ?? <IconChevronDownOutlineRegular />}
      open={open}
      expandable
      expandOnRowClick
      onToggle={() => setOpen(!open)}
    >
      {children}
    </DisclosureRow>
  )
}
