import { useEffect, useState } from 'react'
import type { CheckSession } from '@/types/execution'

export function useStepImage(session: CheckSession, id: string, step?: number) {
  const [image, setImage] = useState<{ step: number; src?: string }>()
  const ready = image?.step === step
  useEffect(() => {
    if (ready) return
    if (step === undefined) {
      setImage(undefined)
      return
    }
    let disposed = false
    async function load(target: number) {
      let url: string | undefined
      try {
        const blob = await session.screenshot(id, target)
        if (disposed) return
        url = URL.createObjectURL(blob)
        const next = new Image()
        next.src = url
        await next.decode()
        if (disposed) return
        setImage({ step: target, src: url })
        url = undefined
      } catch {
        if (!disposed) setImage({ step: target })
      } finally {
        if (url) URL.revokeObjectURL(url)
      }
    }
    void load(step)
    return () => {
      disposed = true
    }
  }, [session, id, step, ready])
  // 新截图解码完成后再一起切换图文，替换后释放上一张截图。
  useEffect(
    () => () => {
      if (image?.src) URL.revokeObjectURL(image.src)
    },
    [image],
  )
  return step === undefined ? undefined : image
}
