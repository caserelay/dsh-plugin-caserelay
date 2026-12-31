import { errorNotice, type Notice } from '@/shared/messages'
import { useTranslation } from '@/client/i18n'
import { Button, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { CreateProjectForm } from '@/client/pages/WelcomePage/CreateProjectForm'
import type { WelcomePageProps } from '@/types/ui/project'

export function WelcomePage({
  current,
  actions,
  finish,
  renderFactorySlot,
}: WelcomePageProps) {
  const t = useTranslation()
  const [mode, setMode] = useState<'home' | 'create' | 'open'>('home')
  const [path, setPath] = useState(current?.site ? '' : current?.root || '')
  const [picking, setPicking] = useState(false)
  const [error, setError] = useState<Notice>('')
  const [busy, setBusy] = useState(false)
  async function perform(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      setError(errorNotice(e, 'error.openProject'))
    } finally {
      setBusy(false)
    }
  }
  function choose(folder: string) {
    setPicking(false)
    setError('')
    if (mode === 'create') setPath(folder)
    else void perform(async () => finish(await actions.open(folder)))
  }
  return (
    <>
      {picking &&
        renderFactorySlot(
          'directory.browser',
          {
            open: true,
            busy,
            onPicked: choose,
            onCancel: () => setPicking(false),
            onError: (message) => {
              setPicking(false)
              setError(message)
            },
          },
          {
            fallback: (
              <div role="alert">
                {t('project.noPicker')}
                <Button onClick={() => setPicking(false)}>
                  {t('common.back')}
                </Button>
              </div>
            ),
          },
        )}
      <section className="welcome">
        {mode === 'home' ? (
          <>
            <h1>{t('project.welcome')}</h1>
            <p>{t('project.start')}</p>
            <div className="choice">
              <div>
                <h2>{t('project.createTest')}</h2>
                <p>{t('project.createHint')}</p>
              </div>
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => {
                  setError('')
                  setMode('create')
                }}
              >
                {t('project.create')}
              </Button>
            </div>
            <div className="choice">
              <div>
                <h2>{t('project.openExisting')}</h2>
                <p>{t('project.openHint')}</p>
              </div>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setError('')
                  setMode('open')
                }}
              >
                {t('project.open')}
              </Button>
            </div>
            <div className="choice demo">
              <div>
                <h2>
                  {t('project.demo')}{' '}
                  <Tag tone="info">{t('project.demoCount')}</Tag>
                </h2>
                <p>{t('project.demoHint')}</p>
                <small>
                  {t('project.location')}{' '}
                  {t.message(actions.demoLocation(current?.root))}
                </small>
              </div>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  perform(async () => finish(await actions.demo(current?.root)))
                }
              >
                {t('project.try')}
              </Button>
            </div>
          </>
        ) : (
          <>
            <header>
              <h2>
                {mode === 'create'
                  ? t('project.createTest')
                  : t('project.openExisting')}
              </h2>
              <Button
                disabled={busy}
                onClick={() => {
                  setPicking(false)
                  setMode('home')
                  setError('')
                }}
              >
                {t('common.back')}
              </Button>
            </header>
            <p>
              {mode === 'create'
                ? t('project.folderHint')
                : t('project.rootHint')}
            </p>
            {mode === 'create' && path && <p className="path">{path}</p>}
            <Button
              variant="outline"
              disabled={busy || picking}
              onClick={() => {
                setError('')
                setPicking(true)
              }}
            >
              {t('project.choose')}
            </Button>
            {mode === 'create' && path && (
              <CreateProjectForm
                busy={busy}
                onCreate={(data) =>
                  perform(async () =>
                    finish(
                      await actions.open(
                        path,
                        'create ' + JSON.stringify(data),
                      ),
                    ),
                  )
                }
              />
            )}
            {mode === 'open' &&
              actions.recent().map((w) => (
                <div className="row" key={w.workspaceId}>
                  <div>
                    <b>{w.title}</b>
                    <p>{w.path}</p>
                  </div>
                  <Button disabled={busy} onClick={() => choose(w.path)}>
                    {t('common.open')}
                  </Button>
                </div>
              ))}
          </>
        )}
        {busy && <p role="status">{t('project.preparing')}</p>}
        {error && <p role="alert">{t.message(error)}</p>}
      </section>
    </>
  )
}
