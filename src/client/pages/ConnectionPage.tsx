import { useTranslation } from '@/client/i18n'
import { AgentTask } from '@/client/components/AgentTask'
import { Button, Modal, StateDot } from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useSyncExternalStore } from 'react'
import { browserReady, type BrowserDependencies } from '@/shared/dependencies'
import type { ConnectionPageProps } from '@/types/ui/execution'
import type { CheckSession } from '@/types/execution'

function DependencyList({ result }: { result: BrowserDependencies }) {
  const t = useTranslation()
  const skillLabels = {
    ready: t('dependencies.available'),
    missing: t('dependencies.missing'),
    disabled: t('dependencies.disabled'),
    unknown: t('dependencies.unknown'),
  }
  const cliLabels = {
    ready: t('dependencies.found'),
    missing: t('dependencies.missing'),
    unknown: t('dependencies.unknown'),
  }
  return (
    <div className="dependency-list">
      <section>
        <header>
          <strong>Ego Lite</strong>
          <span>
            <StateDot state={result.cli === 'ready' ? 'done' : 'warning'} />
            {cliLabels[result.cli]}
          </span>
        </header>
        {result.cli === 'ready' ? (
          <p>
            {t('dependencies.found')} <code>ego-browser</code>{' '}
            {t('dependencies.auto')}
          </p>
        ) : (
          <>
            <p>
              {result.cli === 'unknown'
                ? t('dependencies.checkFailed')
                : t('dependencies.notFound')}{' '}
              {t('dependencies.onHost')}{' '}
              <a href="https://lite.ego.app/" target="_blank" rel="noreferrer">
                {t('dependencies.install')}
              </a>
              {t('dependencies.restart')}
            </p>
            <p>
              {t('dependencies.ifInstalled')} <code>ego-browser skill</code>{' '}
              {t('dependencies.checkPath')}
            </p>
          </>
        )}
      </section>
      <section>
        <header>
          <strong>ego-browser Skill</strong>
          <span>
            <StateDot state={result.skill === 'ready' ? 'done' : 'warning'} />
            {skillLabels[result.skill]}
          </span>
        </header>
        {result.skill === 'ready' && <p>{t('dependencies.enabled')}</p>}
        {result.skill === 'disabled' && <p>{t('dependencies.enable')}</p>}
        {result.skill === 'unknown' && <p>{t('dependencies.unreadable')}</p>}
        {result.skill === 'missing' && (
          <>
            <p>
              {t('dependencies.installSkill')} <code>.agents/skills</code>{' '}
              {t('dependencies.reopen')}
            </p>
            <pre>npx skills add citrolabs/ego-lite --skill ego-browser</pre>
            <a
              href="https://github.com/citrolabs/ego-lite#quick-start"
              target="_blank"
              rel="noreferrer"
            >
              {t('dependencies.docs')}
            </a>
          </>
        )}
      </section>
    </div>
  )
}

function CheckPanel({
  session,
  active,
  busy,
}: ConnectionPageProps & { session: CheckSession }) {
  const t = useTranslation()
  const checks = session.dependencies
  const { result, pending, dialog } = useSyncExternalStore(
    checks.subscribe,
    checks.snapshot,
  )
  useEffect(() => {
    if (active) {
      checks.close()
      void checks.refresh()
    }
  }, [active, checks])
  const ready = result && browserReady(result)
  const refresh = (
    <Button
      variant="outline"
      disabled={pending || busy}
      onClick={() => void checks.refresh()}
    >
      {pending ? t('common.checking') : t('dependencies.again')}
    </Button>
  )
  return (
    <>
      <section
        hidden={!active}
        aria-label={t('nav.dependencies')}
        id="cr-check-panel"
      >
        <header>
          <h2>{t('nav.dependencies')}</h2>
          {refresh}
        </header>
        <p>{t('dependencies.hint')}</p>
        <div aria-live="polite" aria-busy={pending}>
          {result ? (
            <DependencyList result={result} />
          ) : (
            <p>{t('dependencies.checking')}</p>
          )}
        </div>
        <AgentTask busy={busy || pending || !ready} session={session} />
      </section>
      {!active && dialog && result && (
        <Modal
          open
          className="caserelay-panel caserelay-dependencies"
          title={ready ? t('dependencies.ready') : t('dependencies.review')}
          closeLabel={t('common.close')}
          onClose={checks.close}
          footer={
            <>
              <Button onClick={checks.close}>
                {ready ? t('dependencies.continue') : t('common.close')}
              </Button>
              {!ready && refresh}
            </>
          }
        >
          <DependencyList result={result} />
          {ready && <p>{t('dependencies.return')}</p>}
        </Modal>
      )}
    </>
  )
}

export function ConnectionPage({ session, busy, active }: ConnectionPageProps) {
  const t = useTranslation()
  if (!session) return active ? <p>{t('dependencies.open')}</p> : null
  return <CheckPanel session={session} busy={busy} active={active} />
}
