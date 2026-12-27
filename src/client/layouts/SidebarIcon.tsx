import type { SidebarIconProps } from '@/types/ui/project'

export function SidebarIcon({ size }: SidebarIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
    >
      <path d="M16 5a8 8 0 1 0 2 12M9 11l3 3 9-9" />
    </svg>
  )
}
