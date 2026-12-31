import { useTranslation } from '@/client/i18n'
import {
  Button,
  IconChevronLeftOutlineRegular,
  IconChevronRightOutlineRegular,
  IconCloseOutlineRegular,
  Modal,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useLayoutEffect, useRef } from 'react'
import { StepDetails } from '@/client/components/StepEvidence/StepDetails'
import type { StepPreviewProps } from '@/types/ui/stepEvidence'

export function StepPreview({ steps, children, close }: StepPreviewProps) {
  const t = useTranslation()
  const { step, available, count, select } = steps
  const index = available.indexOf(steps.target)
  const previous = available[index - 1]
  const next = available[index + 1]
  const details = useRef<HTMLDListElement>(null)
  useLayoutEffect(() => {
    details.current?.scrollTo(0, 0)
  }, [step])
  return (
    <Modal
      open
      headless
      className="caserelay-step-preview"
      title={t('steps.screenshots')}
      onClose={close}
      onKeyDownCapture={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
          return
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        event.stopPropagation()
        const target = event.key === 'ArrowLeft' ? previous : next
        if (target) select(target)
      }}
    >
      <Button
        className="preview-close"
        aria-label={t('steps.close')}
        onClick={close}
      >
        <IconCloseOutlineRegular size={16} />
      </Button>
      <div className="preview-controls">
        {available.length > 1 && (
          <Button
            aria-label={t('steps.previous')}
            title={t('steps.previousKey')}
            aria-disabled={!previous}
            onClick={() => previous && select(previous)}
          >
            <IconChevronLeftOutlineRegular size={18} />
          </Button>
        )}
        <span aria-live="polite" aria-atomic="true">
          {steps.target !== step
            ? t('steps.loading')
            : t('steps.of', { step, count })}
        </span>
        {available.length > 1 && (
          <Button
            aria-label={t('steps.next')}
            title={t('steps.nextKey')}
            aria-disabled={!next}
            onClick={() => next && select(next)}
          >
            <IconChevronRightOutlineRegular size={18} />
          </Button>
        )}
      </div>
      {children}
      <dl
        ref={details}
        className="preview-details"
        tabIndex={0}
        aria-label={t('steps.details')}
      >
        <StepDetails {...steps} />
      </dl>
    </Modal>
  )
}
