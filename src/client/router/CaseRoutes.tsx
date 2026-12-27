import { GeneratePage } from '@/client/pages/GeneratePage'
import { Navigate } from 'react-router'
import { useState } from 'react'
import { BatchPage } from '@/client/pages/BatchPage'
import { CaseListPage } from '@/client/pages/CaseListPage'
import { CaseDetailPage } from '@/client/pages/CaseDetailPage'
import { CaseEditorPage } from '@/client/pages/CaseEditorPage'
import { useCases } from '@/client/hooks/useCases'
import { useProjectRouter } from '@/client/router/useProjectRouter'
import { relatedItems } from '@/client/utils/caseTarget'
import { paths, editRoute, detailRoute } from '@/client/router/routes'
import type { BatchScope } from '@/types/batch'
import type { CaseItem } from '@/types/cases'
import type { CaseRoutesProps, EditDraft } from '@/types/ui/routes'

export function CaseRoutes({
  queue,
  scope,
  changeScope,
  store,
  project,
  session,
  scrollToTop,
}: CaseRoutesProps) {
  const { folders, items, errors, loading, message, saved } = useCases(
    store,
    project,
  )
  const [resetVersion, resetList] = useState(0)
  const { route, navigate, page, casePath } = useProjectRouter()
  const [drafts, setDrafts] = useState<EditDraft[]>([])
  const [newKey, resetNew] = useState(0)
  function setScope(next: BatchScope) {
    if (!scope) changeScope(next)
    navigate(paths.batch)
  }
  function edit(item: CaseItem | 'new', copy = false) {
    if (item === 'new') return navigate(paths.create)
    setDrafts((old) =>
      old.some((d) => d.item.path === item.path && d.copy === copy)
        ? old
        : [...old, { item, from: route, copy }],
    )
    navigate(editRoute(item.path, copy))
  }

  const detail =
    page === 'detail' ? items.find((item) => item.path === casePath) : undefined
  const closed =
    (page === 'batch' && !scope) ||
    ((page === 'edit' || page === 'promote') &&
      !drafts.some((d) => editRoute(d.item.path, d.copy) === route))
  return (
    <>
      {closed && <Navigate replace to={paths.cases} />}
      {scope && (
        <div hidden={route !== paths.batch}>
          <BatchPage
            queue={queue}
            scope={scope}
            project={project}
            session={session}
            started={() => {
              changeScope(undefined)
              navigate(paths.tasks)
            }}
            back={() => {
              changeScope(undefined)
              navigate(paths.cases)
            }}
          />
        </div>
      )}
      <div hidden={page !== 'generate'}>
        {session ? (
          <GeneratePage
            folders={folders}
            session={session}
            store={store}
            saved={saved}
            plan={scope ? undefined : setScope}
            back={() => navigate(paths.cases)}
          />
        ) : (
          <p>请先打开项目会话。</p>
        )}
      </div>
      <div hidden={route !== paths.create}>
        <CaseEditorPage
          folders={folders}
          key={newKey}
          store={store}
          close={(msg) => {
            resetNew((n) => n + 1)
            navigate(paths.cases)
            if (msg) resetList((n) => n + 1)
            saved(msg)
          }}
        />
      </div>
      {drafts.map(({ item, from, copy }) => (
        <div
          key={editRoute(item.path, copy)}
          hidden={route !== editRoute(item.path, copy)}
        >
          <CaseEditorPage
            copy={copy}
            folders={folders}
            store={store}
            item={item}
            close={(msg, relocated) => {
              setDrafts((old) =>
                old.filter((d) => d.item.path !== item.path || d.copy !== copy),
              )
              if (relocated) resetList((n) => n + 1)
              navigate(relocated ? paths.cases : from)
              saved(msg)
            }}
          />
        </div>
      ))}
      {detail ? (
        <CaseDetailPage
          queue={queue}
          key={detail.path}
          item={detail}
          project={project}
          session={session}
          back={() => navigate(paths.cases)}
          edit={() => edit(detail)}
          promote={() => edit(detail, true)}
          related={relatedItems(items, detail)}
          open={(path) => navigate(detailRoute(path))}
        />
      ) : (
        page === 'detail' && (
          <p>
            {loading
              ? '正在读取用例…'
              : '用例不存在或无法读取，请返回测试用例列表。'}
          </p>
        )
      )}

      <div hidden={page !== 'cases'}>
        <CaseListPage
          items={items}
          errors={errors}
          loading={loading}
          message={message}
          resetVersion={resetVersion}
          scope={scope}
          setScope={setScope}
          edit={edit}
          scrollToTop={scrollToTop}
        />
      </div>
    </>
  )
}
