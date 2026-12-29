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
      title="步骤截图"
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
      <Button className="preview-close" aria-label="关闭预览" onClick={close}>
        <IconCloseOutlineRegular size={16} />
      </Button>
      <div className="preview-controls">
        {available.length > 1 && (
          <Button
            aria-label="上一步"
            title="上一步（←）"
            aria-disabled={!previous}
            onClick={() => previous && select(previous)}
          >
            <IconChevronLeftOutlineRegular size={18} />
          </Button>
        )}
        <span aria-live="polite" aria-atomic="true">
          {steps.target !== step ? '读取截图…' : `第 ${step} / ${count} 步`}
        </span>
        {available.length > 1 && (
          <Button
            aria-label="下一步"
            title="下一步（→）"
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
        aria-label="步骤详情"
      >
        <StepDetails {...steps} />
      </dl>
    </Modal>
  )
}
