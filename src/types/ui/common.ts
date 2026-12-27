import type { ReactNode } from 'react'

export type FilterMenuProps = {
  label: string
  clearable?: boolean
  placeholder?: string
} & (
  | {
      multiple: true
      options: { id: string; label: string }[]
      value: string[]
      onChange: (value: string[]) => void
    }
  | {
      multiple?: false
      options: string[]
      value: string
      onChange: (value: string) => void
    }
)

export interface DisclosureProps {
  title: string
  icon?: ReactNode
  children: ReactNode
}

export interface CaseMarkdownProps {
  text: string
}

export interface ScreenshotProps {
  src: string
  alt: string
  onOpen?: () => void
  onError?: () => void
}
