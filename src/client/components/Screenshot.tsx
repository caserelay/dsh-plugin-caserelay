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
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const picture = src ? (
    <img key={src} src={src} alt={alt} onError={onError} />
  ) : (
    <span role="status">{error ? '截图已不可用' : '读取截图…'}</span>
  )
  return (
    <>
      <button
        className="screenshot-preview"
        type="button"
        aria-label={'查看原图 · ' + alt}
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
                labels={{ dialog: alt, close: '关闭预览' }}
                onClose={close}
              />
            ))}
    </>
  )
}
