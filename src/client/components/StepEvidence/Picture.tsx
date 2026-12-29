import { IconDownloadOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { Screenshot } from '@/client/components/Screenshot'
import { StepPreview } from '@/client/components/StepEvidence/StepPreview'
import type { PictureProps } from '@/types/ui/stepEvidence'

export function Picture({ id, steps, src, error }: PictureProps) {
  const label = steps ? '第 ' + steps.step + ' 步截图' : '前置条件阻塞现场'
  return (
    <figure className="step-picture">
      <Screenshot
        src={src}
        alt={label}
        error={error}
        renderPreview={
          steps
            ? (picture, close) => (
                <StepPreview steps={steps} close={close}>
                  {picture}
                </StepPreview>
              )
            : undefined
        }
      />
      {src && (
        <figcaption>
          <span>点击截图查看大图</span>
          <a
            href={src}
            download={id + '-' + (steps?.step ?? 'precondition') + '.png'}
            aria-label={'下载' + label}
          >
            <IconDownloadOutlineRegular size={14} />
            下载截图
          </a>
        </figcaption>
      )}
    </figure>
  )
}
