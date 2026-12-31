import { useTranslation } from '@/client/i18n'
import { IconDownloadOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { Screenshot } from '@/client/components/Screenshot'
import { StepPreview } from '@/client/components/StepEvidence/StepPreview'
import type { PictureProps } from '@/types/ui/stepEvidence'

export function Picture({ id, steps, src, error }: PictureProps) {
  const t = useTranslation()
  const label = steps
    ? t('steps.image', { step: steps.step })
    : t('steps.blocked')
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
          <span>{t('steps.zoom')}</span>
          <a
            href={src}
            download={id + '-' + (steps?.step ?? 'precondition') + '.png'}
            aria-label={t('common.downloadLabel', { label })}
          >
            <IconDownloadOutlineRegular size={14} />
            {t('steps.download')}
          </a>
        </figcaption>
      )}
    </figure>
  )
}
