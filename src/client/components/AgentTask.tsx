import { useTranslation } from '@/client/i18n'
import { Screenshot } from '@/client/components/Screenshot'
import { Disclosure } from '@/client/components/Disclosure'
import { LiveSteps, StepGallery } from '@/client/components/StepEvidence'
import { PromptPreview } from './PromptPreview'
import {
  Button,
  StateDot,
  type StateDotState,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { evidencePath, probePrompt } from '@/client/dsh/probe'
import { useProbe } from '@/client/hooks/useProbe'
import type { ProbeStatus } from '@/types/execution'
import type { AgentTaskProps, WaitNoticeProps } from '@/types/ui/execution'

export const indicator: Record<ProbeStatus, StateDotState> = {
  sending: 'ongoing',
  queued: 'ongoing',
  running: 'ongoing',
  loading: 'ongoing',
  passed: 'done',
  blocked: 'warning',
  failed: 'error',
  error: 'warning',
  cancelled: 'idle',
  unknown: 'warning',
  detached: 'warning',
}

export function AgentTask({ task, busy = false, session }: AgentTaskProps) {
  const t = useTranslation()
  const labels: Record<ProbeStatus, string> = {
    sending: t('status.sending'),
    queued: t('status.waiting'),
    running: t('status.running'),
    loading: t('status.reading'),
    passed: t('status.passed'),
    blocked: t('status.blocked'),
    failed: t('status.failed'),
    error: t('status.error'),
    cancelled: t('status.interrupted'),
    unknown: t('status.unknown'),
    detached: t('status.detached'),
  }
  const {
    slow,
    detach,
    available,
    start,
    pending,
    result,
    warning,
    preview,
    run,
    reload,
  } = useProbe(session, task)
  return (
    <aside>
      {!task && (
        <>
          <h2>{t('probe.title')}</h2>
          <p>{t('probe.description')}</p>
        </>
      )}
      <Disclosure title={t('run.preview')}>
        {task ? (
          <PromptPreview task={task} runId={run?.id} />
        ) : (
          <p className="task-text">{probePrompt(run?.id || '本次任务编号')}</p>
        )}
      </Disclosure>
      <Button
        variant={task ? 'primary' : 'outline'}
        disabled={busy || pending}
        onClick={start}
      >
        {task
          ? pending
            ? t('run.running')
            : result
              ? t('run.rerun')
              : t('run.start')
          : pending
            ? t('common.checking')
            : result
              ? t('probe.retry')
              : t('probe.start')}
      </Button>
      {result && (
        <section className="check-result" aria-live="polite">
          {task && pending && run?.steps ? (
            <LiveSteps
              key={run.id}
              session={session}
              task={task}
              id={run.id}
              started={run.started}
              label={labels[result.status]}
            />
          ) : (
            <b className="check-status">
              <StateDot state={indicator[result.status]} />
              {result.preconditionBlocked
                ? t('status.precondition')
                : labels[result.status]}
            </b>
          )}
          {result.status === 'detached' && (
            <Button size="sm" onClick={reload}>
              {t('probe.wait')}
            </Button>
          )}
          {slow && <WaitNotice detach={detach} reload={reload} />}
          {task && run?.steps && !pending ? (
            <StepGallery
              key={run.id}
              task={task}
              session={session}
              id={run.id}
              available={available}
              text={result.notice ? t.message(result.notice) : result.text}
              preconditionBlocked={result.preconditionBlocked}
              cleanupIssue={result.cleanupIssue}
            />
          ) : (
            (result.notice || result.text) &&
            !(task && pending) && (
              <p>{t.message(result.notice ?? result.text)}</p>
            )
          )}
          {warning && (
            <>
              <p role="alert">{t.message(warning)}</p>
              <Button size="sm" onClick={reload}>
                {t('probe.reload')}
              </Button>
            </>
          )}
          {preview && run && (
            <figure>
              <Screenshot
                src={preview}
                alt={
                  task ? t('probe.caseScreenshot') : t('probe.inputScreenshot')
                }
              />
              <figcaption>
                <a href={preview} download={run.id + '.png'}>
                  {t('steps.download')}
                </a>{' '}
                · {evidencePath(run.id)}
              </figcaption>
            </figure>
          )}
        </section>
      )}
    </aside>
  )
}

export function WaitNotice({ detach, reload }: WaitNoticeProps) {
  const t = useTranslation()
  return (
    <div>
      <p>{t('probe.timeout')}</p>
      <Button size="sm" variant="outline" onClick={reload}>
        {t('probe.refresh')}
      </Button>
      <Button size="sm" onClick={detach}>
        {t('probe.stop')}
      </Button>
    </div>
  )
}
