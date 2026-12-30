import logo from '../../../icon.svg'
import type { SidebarIconProps } from '@/types/ui/project'

export function SidebarIcon({ size }: SidebarIconProps) {
  return <img src={logo} width={size} height={size} alt="" />
}
