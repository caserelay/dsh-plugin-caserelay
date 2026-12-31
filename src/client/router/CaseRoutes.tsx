import { msg } from '@/shared/messages'
import { useTranslation } from '@/client/i18n'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { GeneratePage } from '@/client/pages/GeneratePage'
import { Navigate } from 'react-router'
import { useMemo, useState } from 'react'
import { caseOptions } from '@/client/utils/caseFilters'
import { BatchPage } from '@/client/pages/BatchPage'
import { CaseListPage } from '@/client/pages/CaseListPage'
import { CaseDetailPage } from '@/client/pages/CaseDetailPage'
import { CaseEditorPage } from '@/client/pages/CaseEditorPage'
import { RulesPage } from '@/client/pages/RulesPage'
import { useCatalog } from '@/client/hooks/useCases'
import { useProjectRouter } from '@/client/router/useProjectRouter'
import { relatedItems } from '@/client/utils/caseTarget'
import { paths, editRoute, detailRoute } from '@/client/router/routes'
import type { CaseItem } from '@/types/cases'
import type { CaseRoutesProps, EditDraft } from '@/types/ui/routes'

export function CaseRoutes({
  queue,
  store,
  project,
  session,
  scrollToTop,
}: CaseRoutesProps) {
  const t = useTranslation()
  const backLabels = {
    tasks: t('nav.backTaskList'),
    reports: t('nav.backReports'),
    exceptions: t('nav.backIssues'),
  }
  const { folders, items, errors, loading, message, saved } = useCatalog()
  const options = useMemo(() => caseOptions(items), [items])
  const [resetVersion, resetList] = useState(0)
  const {
    route,
    navigate,
    page,
    casePath,
    origin,
    listPage,
    batch,
    openBatch,
  } = useProjectRouter()
  const listPath = paths[listPage]
  const backLabel = origin ? backLabels[origin.page] : t('nav.backCases')
  function backFromDetail() {
    navigate(origin ? paths[origin.page] : listPath, origin)
  }
  const [drafts, setDrafts] = useState<EditDraft[]>([])
  const [newKey, resetNew] = useState(0)
  function edit(item: CaseItem | 'new', copy = false) {
    if (item === 'new') return navigate(paths.create)
    setDrafts((old) =>
      old.some((d) => d.item.path === item.path && d.copy === copy)
        ? old
        : [...old, { item, from: route, copy, origin }],
    )
    navigate(editRoute(item.path, copy), origin)
  }

  const detail =
    page === 'detail' ? items.find((item) => item.path === casePath) : undefined
  const closed =
    (page === 'batch' && !batch) ||
    ((page === 'edit' || page === 'promote') &&
      !drafts.some((d) => editRoute(d.item.path, d.copy) === route))
  return (
    <>
      {page === 'rules' && <RulesPage store={store} />}
      {closed && <Navigate replace to={listPath} />}
      {batch && (
        <BatchPage
          queue={queue}
          scope={batch}
          project={project}
          session={session}
          started={() => navigate(paths.tasks)}
          back={() => navigate(listPath)}
        />
      )}
      <div hidden={page !== 'generate'}>
        {session ? (
          <GeneratePage
            options={options}
            folders={folders}
            session={session}
            store={store}
            saved={saved}
            plan={openBatch}
            back={() => navigate(listPath)}
          />
        ) : (
          <p>{t('error.noSession')}</p>
        )}
      </div>
      <div hidden={route !== paths.create}>
        <CaseEditorPage
          options={options}
          folders={folders}
          key={newKey}
          store={store}
          close={(msg) => {
            resetNew((n) => n + 1)
            navigate(msg ? paths.cases : listPath)
            if (msg) resetList((n) => n + 1)
            saved(msg)
          }}
        />
      </div>
      {drafts.map(({ item, from, copy, origin: draftOrigin }) => (
        <div
          key={editRoute(item.path, copy)}
          hidden={route !== editRoute(item.path, copy)}
        >
          <CaseEditorPage
            options={options}
            copy={copy}
            folders={folders}
            store={store}
            item={item}
            close={(msg, relocated) => {
              setDrafts((old) =>
                old.filter((d) => d.item.path !== item.path || d.copy !== copy),
              )
              if (relocated) {
                resetList((n) => n + 1)
                navigate(paths.cases)
              } else navigate(from, draftOrigin)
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
          back={backFromDetail}
          backLabel={backLabel}
          edit={() => edit(detail)}
          promote={() => edit(detail, true)}
          related={relatedItems(items, detail)}
          open={(path) => navigate(detailRoute(path), origin)}
        />
      ) : (
        page === 'detail' &&
        (loading ? (
          <p>{t('cases.loading')}</p>
        ) : (
          <>
            <p>{t('cases.unavailable')}</p>
            <Button size="sm" onClick={backFromDetail}>
              {backLabel}
            </Button>
          </>
        ))
      )}

      <div hidden={page !== listPage}>
        <CaseListPage
          key={listPage}
          session={session}
          stage={listPage === 'cases' ? undefined : listPage}
          items={items}
          errors={errors}
          loading={loading}
          message={message}
          resetVersion={resetVersion}
          edit={edit}
          remove={async (target) => {
            await store.remove(target)
            const removed = Array.isArray(target) ? target : [target]
            const removedPaths = new Set(removed.map((item) => item.path))
            setDrafts((old) =>
              old.filter((d) => !removedPaths.has(d.item.path)),
            )
            saved(
              removed.length === 1
                ? msg('case.removed', { title: removed[0].title })
                : msg('case.removedMany', { count: removed.length }),
            )
          }}
          scrollToTop={scrollToTop}
        />
      </div>
    </>
  )
}
