import type { ReactNode } from 'react'

interface PageControlsProps {
  label: string
  page: number
  pages: number
  change: (page: number) => void
}

export interface PaginationProps extends PageControlsProps {
  unit: 'items' | 'batches'
  size: number
  resize: (size: number) => void
}

export interface PageSummaryProps extends PageControlsProps {
  first: number
  last: number
  count: string
  loading: boolean
  clear?: () => void
  message?: string
}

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
  disabled?: boolean
  defaultOpen?: boolean
  icon?: ReactNode
  children: ReactNode
}

export interface CaseMarkdownProps {
  text: string
}

export interface ScreenshotProps {
  src: string | undefined
  alt: string
  error?: boolean
  onError?: () => void
  renderPreview?: (picture: ReactNode, close: () => void) => ReactNode
}
