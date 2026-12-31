import { useTranslation } from '@/client/i18n'
import { useMemo, useRef, useState } from 'react'
import { Picture } from '@/client/components/StepEvidence/Picture'
import { StepDetails } from '@/client/components/StepEvidence/StepDetails'
import { StepOverview } from '@/client/components/StepEvidence/StepOverview'
import { StepSwitch } from '@/client/components/StepEvidence/StepSwitch'
import { useStepImage } from '@/client/components/StepEvidence/useStepImage'
import { stepPlan } from '@/client/utils/evidence'
import type { StepGalleryProps, StepSelection } from '@/types/ui/stepEvidence'

export { LiveSteps } from '@/client/components/StepEvidence/LiveSteps'

export function StepGallery({
  session,
  id,
  task,
  available,
  text,
  systemNote,
  preconditionBlocked,
  cleanupIssue,
}: StepGalleryProps) {
  const t = useTranslation()
  const { count, actions, expected } = task
  const { results, note, reached } = useMemo(
    () => stepPlan(text, count, preconditionBlocked),
    [text, count, preconditionBlocked],
  )
  const [choice, setChoice] = useState<StepSelection>()
  const content = useRef<HTMLDivElement>(null)
  function select(step: StepSelection) {
    const section = content.current
    const panel = section?.closest('.caserelay-panel')
    if (section && panel) {
      // 靠近页底时，只保留维持当前滚动位置所需的高度。
      const remaining =
        panel.scrollHeight - panel.clientHeight - panel.scrollTop
      section.style.minHeight =
        panel.scrollTop > 0
          ? Math.max(0, section.offsetHeight - remaining) + 'px'
          : ''
    }
    setChoice(step)
  }
  const rows = Array.from({ length: count }, (_, index) => ({
    step: index + 1,
    action: actions?.[index],
    expected: expected?.[index],
    result: results.get(index + 1),
    notRun: index >= reached,
  }))
  const firstIssue = rows.find(
    ({ result }) => result && result.status !== 'PASS',
  )
  const requested =
    choice ??
    (preconditionBlocked
      ? 'precondition'
      : (firstIssue?.step ?? available[0] ?? 1))
  const target =
    requested === 'precondition'
      ? available[0]
      : typeof requested === 'number' &&
          requested <= reached &&
          available.includes(requested)
        ? requested
        : undefined
  const image = useStepImage(session, id, target)
  const current =
    requested === 'precondition' ? requested : (image?.step ?? requested)
  const selected = typeof current === 'number' ? rows[current - 1] : undefined
  return (
    <section className="step-gallery" aria-label={t('steps.execution')}>
      {note && (
        <p className="task-text">{systemNote ? t.record(note) : note}</p>
      )}
      {cleanupIssue && (
        <p className="execution-warning">
          <b>{t('steps.cleanupIssue')}</b>
          {cleanupIssue}
        </p>
      )}
      <StepSwitch
        rows={rows}
        current={current}
        requested={requested}
        preconditionBlocked={!!preconditionBlocked}
        select={select}
      />
      {preconditionBlocked && !selected && (
        <div className="step-content" ref={content}>
          <p className="execution-warning">
            <b>{t('status.precondition')}</b>
            {preconditionBlocked}
          </p>
          {current === 'precondition' && target !== undefined && (
            <Picture id={id} src={image?.src} error={!!image && !image.src} />
          )}
        </div>
      )}
      {selected ? (
        <div className="step-content" ref={content}>
          <dl
            className="step-details"
            aria-label={t('steps.detail', { step: selected.step })}
          >
            <StepDetails {...selected} />
          </dl>
          {target !== undefined ? (
            <Picture
              key={id}
              src={image?.src}
              error={!!image && !image.src}
              id={id}
              steps={{ ...selected, count, available, select, target }}
            />
          ) : (
            !selected.notRun && (
              <div className="step-missing">{t('steps.missingHere')}</div>
            )
          )}
        </div>
      ) : (
        current === 'all' && (
          <StepOverview rows={rows} available={available} select={select} />
        )
      )}
    </section>
  )
}
