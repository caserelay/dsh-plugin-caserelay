import { CaseContext, useCases } from '@/client/hooks/useCases'
import { TaskQueue } from '@/client/tasks/queue'
import { TasksPage } from '@/client/pages/TasksPage'
import { useMemo, useEffect } from 'react'
import { ReportsPage } from '@/client/pages/ReportsPage'
import { Navigate } from 'react-router'
import { EnvironmentsPage } from '@/client/pages/EnvironmentsPage'
import { ConnectionPage } from '@/client/pages/ConnectionPage'
import { CaseRoutes } from '@/client/router/CaseRoutes'
import { paths } from '@/client/router/routes'
import { useProjectRouter } from '@/client/router/useProjectRouter'
import type { ProjectRoutesProps } from '@/types/ui/routes'

export function ProjectRoutes({
  project,
  cases,
  session,
  busy,
  scrollToTop,
  save,
}: ProjectRoutesProps) {
  const { page, origin, listPage } = useProjectRouter()
  // 从报告查看、编辑用例时保留列表，避免丢失筛选、展开状态和当前截图。
  const reportPage =
    page === 'reports' || page === 'exceptions' ? page : origin?.page
  const queue = useMemo(
    () => (session ? new TaskQueue(session) : undefined),
    [session, project.root],
  )
  useEffect(() => queue?.connect(), [queue])
  const catalog = useCases(cases, project)
  const casesActive =
    page === 'rules' ||
    page === listPage ||
    page === 'create' ||
    page === 'generate' ||
    page === 'batch' ||
    page === 'promote' ||
    page === 'edit' ||
    page === 'detail'
  // Preserve in-flight tasks and unsaved changes when switching menu sections.
  return (
    <CaseContext.Provider value={catalog}>
      {page === 'tasks' &&
        (session && queue ? (
          <TasksPage session={session} queue={queue} />
        ) : (
          <p>请先打开项目会话。</p>
        ))}
      {(reportPage === 'reports' || reportPage === 'exceptions') &&
        (session && queue ? (
          <ReportsPage
            queue={queue}
            key={reportPage}
            session={session}
            exceptions={reportPage === 'exceptions'}
            scrollToTop={scrollToTop}
          />
        ) : (
          <p>请先打开项目会话。</p>
        ))}
      {!page && <Navigate replace to={paths.cases} />}
      <section hidden={!casesActive} aria-label="测试用例" id="cr-cases-panel">
        {cases && (
          <CaseRoutes
            queue={queue}
            scrollToTop={scrollToTop}
            session={session}
            project={project}
            store={cases}
          />
        )}
      </section>
      <section
        hidden={page !== 'environments'}
        aria-label="测试环境"
        id="cr-env-panel"
        className="project-environments"
      >
        <EnvironmentsPage project={project} busy={busy} save={save} />
      </section>
      <ConnectionPage session={session} busy={busy} active={page === 'check'} />
    </CaseContext.Provider>
  )
}
