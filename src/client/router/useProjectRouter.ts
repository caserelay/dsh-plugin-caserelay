import { useLocation, useNavigate } from 'react-router'
import { caseListPage, matchPage, paths } from '@/client/router/routes'
import type { BatchScope } from '@/types/batch'
import type { CaseOrigin } from '@/types/ui/routes'

export function useProjectRouter() {
  const { pathname: route, state } = useLocation()
  const origin: CaseOrigin | undefined = state?.origin
  const { page, casePath } = matchPage(route)
  const batch: BatchScope | undefined =
    page === 'batch' ? state?.batch : undefined
  // 详情、编辑和批量操作沿用进入时的列表，切换列表时以当前路由为准。
  const listPage =
    caseListPage(page) ?? caseListPage(state?.listPage) ?? 'cases'
  const go = useNavigate()
  function navigate(to: string, from?: CaseOrigin) {
    if (to !== route)
      void go(to, { replace: true, state: { origin: from, listPage } })
  }
  // 批次仅存在于当前内存路由，离开时由下一页替换。
  function openBatch(scope: BatchScope) {
    void go(paths.batch, { replace: true, state: { listPage, batch: scope } })
  }
  return { route, navigate, origin, page, casePath, listPage, batch, openBatch }
}
