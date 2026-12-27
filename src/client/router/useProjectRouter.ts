import { useLocation, useNavigate } from 'react-router'
import { matchPage } from '@/client/router/routes'

export function useProjectRouter() {
  const { pathname: route } = useLocation()
  const go = useNavigate()
  function navigate(to: string) {
    if (to !== route) void go(to, { replace: true })
  }
  return { route, navigate, ...matchPage(route) }
}
