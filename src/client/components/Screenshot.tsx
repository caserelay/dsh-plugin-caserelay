import { ImageLightbox } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import type { ScreenshotProps } from '@/types/ui/common'

export function Screenshot({ src, alt, onOpen, onError }: ScreenshotProps) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        className="screenshot-preview"
        type="button"
        aria-label={'查看原图 · ' + alt}
        aria-haspopup="dialog"
        onClick={() => {
          onOpen?.()
          setOpen(true)
        }}
      >
        <img src={src} alt={alt} onError={onError} />
      </button>
      {open && (
        <ImageLightbox
          src={src}
          alt={alt}
          labels={{ dialog: alt, close: '关闭预览' }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}
