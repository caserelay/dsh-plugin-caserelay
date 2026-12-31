import { type Notice } from '@/shared/messages'
import { useTranslation } from '@/client/i18n'
import {
  Button,
  IconChevronLeftOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'

export function GenerationHeader({
  folder,
  back,
  children,
  error,
}: {
  folder?: string
  back: () => void
  children?: ReactNode
  error?: Notice
}) {
  const t = useTranslation()
  return (
    <header className={children ? 'draft-bar' : undefined}>
      <h2>
        {t('generate.title')}
        {folder && (
          <span className="draft-folder" title={folder}>
            {folder}
          </span>
        )}
      </h2>
      <div className="draft-actions">
        <Button
          size="sm"
          icon={<IconChevronLeftOutlineRegular />}
          onClick={back}
        >
          {t('nav.backCases')}
        </Button>
        {children}
      </div>
      {error && <p role="alert">{t.message(error)}</p>}
    </header>
  )
}
