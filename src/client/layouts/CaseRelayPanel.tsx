import { errorNotice, type Notice } from '@/shared/messages'
import { useTranslation } from '@/client/i18n'
import { paths, projectHome } from '@/client/router/routes'
import { ProjectRoutes } from '@/client/router/ProjectRoutes'
import { TaskQueue } from '@/client/tasks/queue'
import { useProjectRouter } from '@/client/router/useProjectRouter'
import { ProjectNavigation } from '@/client/layouts/ProjectNavigation'
import {
  useState,
  useLayoutEffect,
  useMemo,
  useEffect,
  useRef,
  useCallback,
} from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import styles from '@/client/styles/panel.scss?inline'
import { WelcomePage } from '@/client/pages/WelcomePage'
import type { Project } from '@/types/project'
import type { CaseRelayPanelProps } from '@/types/ui/project'

export function CaseRelayPanel({
  renderFactorySlot,
  actions,
  available,
  request,
  check,
  activity,
  cases,
}: CaseRelayPanelProps) {
  const t = useTranslation()
  const panel = useRef<HTMLDivElement>(null)
  const scrollToTop = useCallback(() => panel.current?.scrollTo({ top: 0 }), [])
  const { route, navigate, listPage } = useProjectRouter()
  useLayoutEffect(() => {
    scrollToTop()
  }, [route, scrollToTop])
  const switching = route === paths.projects
  const previous = useRef<string>(projectHome)
  const [project, setProject] = useState<Project>()
  const root = project?.site ? project.root : undefined
  const queue = useMemo(
    () => (check && root ? new TaskQueue(check) : undefined),
    [check, root],
  )
  useEffect(() => queue?.connect(), [queue])
  useEffect(() => {
    if (queue && check) return activity.track(queue, check.sessionId)
  }, [activity, queue, check])
  const [error, setError] = useState<Notice>('')
  const [busy, setBusy] = useState(false)
  const [initializing, setInitializing] = useState(available)
  async function perform(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (reason) {
      setError(errorNotice(reason, 'error.connect'))
    } finally {
      setBusy(false)
    }
  }

  function loadProject(command: string) {
    return perform(async () => setProject(await request(command)))
  }

  // Main keys the panel by session so switching workspaces resets all form state.
  useEffect(() => {
    if (available)
      void loadProject('open').finally(() => setInitializing(false))
  }, [])

  return (
    <div className="caserelay-panel" lang={t.locale} ref={panel}>
      <style>{styles}</style>
      <main>
        <header>
          <div className="project-name">
            {project?.site ? (
              <button
                type="button"
                className="project-home"
                aria-label={t('nav.home')}
                title={t('nav.backTasks')}
                onClick={() => {
                  if (switching) setError('')
                  navigate(projectHome)
                }}
              >
                <strong>CaseRelay</strong>
              </button>
            ) : (
              <strong>CaseRelay</strong>
            )}
            {project?.site && !switching && (
              <h1 title={project.site}>{project.site}</h1>
            )}
          </div>
          {project?.site && !switching ? (
            <ProjectNavigation
              queue={queue}
              busy={busy}
              switchProject={() => {
                previous.current =
                  route === paths.batch ? paths[listPage] : route
                navigate(paths.projects)
                setError('')
                scrollToTop()
              }}
              refresh={() => loadProject('open')}
            />
          ) : switching ? (
            <Button
              size="sm"
              disabled={busy}
              onClick={() => {
                navigate(previous.current)
                setError('')
              }}
            >
              {t('nav.backProject')}
            </Button>
          ) : (
            available && (
              <Button
                size="sm"
                disabled={busy}
                onClick={() => loadProject('open')}
              >
                {t('common.reload')}
              </Button>
            )
          )}
        </header>
        {error && <p role="alert">{t.message(error)}</p>}
        {initializing ? (
          <p role="status">{t('project.loading')}</p>
        ) : (
          (switching || !project?.site) && (
            <WelcomePage
              renderFactorySlot={renderFactorySlot}
              actions={actions}
              current={project}
              finish={(next) => {
                navigate(projectHome)
                setProject(next)
                setError('')
              }}
            />
          )
        )}
        {project?.site && (
          <ProjectRoutes
            key={project.root}
            project={project}
            cases={cases}
            session={check}
            queue={queue}
            busy={busy}
            scrollToTop={scrollToTop}
            save={async (input) => {
              setBusy(true)
              try {
                setProject(
                  await request('environment ' + JSON.stringify(input)),
                )
                setError('')
              } finally {
                setBusy(false)
              }
            }}
          />
        )}
      </main>
    </div>
  )
}
