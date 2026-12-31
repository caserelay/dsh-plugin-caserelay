import { useTranslation } from '@/client/i18n'
import { ImageLightbox } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import type { ScreenshotProps } from '@/types/ui/common'

export function Screenshot({
  src,
  alt,
  error,
  onError,
  renderPreview,
}: ScreenshotProps) {
  const t = useTranslation()
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const picture = src ? (
    <img key={src} src={src} alt={alt} onError={onError} />
  ) : (
    <span role="status">{error ? t('steps.missing') : t('steps.loading')}</span>
  )
  return (
    <>
      <button
        className="screenshot-preview"
        type="button"
        aria-label={t('steps.viewOriginal') + ' ' + alt}
        aria-haspopup="dialog"
        disabled={!src}
        onClick={() => setOpen(true)}
      >
        {picture}
      </button>
      {open &&
        (renderPreview
          ? renderPreview(picture, close)
          : src && (
              <ImageLightbox
                src={src}
                alt={alt}
                labels={{ dialog: alt, close: t('steps.close') }}
                onClose={close}
              />
            ))}
    </>
  )
}
