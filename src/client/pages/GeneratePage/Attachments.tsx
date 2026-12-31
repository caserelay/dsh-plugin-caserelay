import { msg, errorNotice, type Notice } from '@/shared/messages'
import { useTranslation } from '@/client/i18n'
import {
  Button,
  IconCloseOutlineRegular,
  IconPaperclipOutlineRegular,
  IconQuestionOutlineRegular,
  Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useRef, useState, type ReactNode } from 'react'
import { prepareFile, type MaterialFile } from './material'

interface AttachmentsProps {
  items: MaterialFile[]
  change: (next: MaterialFile[]) => void
  busy: boolean
  setChecking: (value: boolean) => void
  children: ReactNode
}

export function Attachments({
  items,
  change,
  busy,
  setChecking,
  children,
}: AttachmentsProps) {
  const t = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<Notice>('')

  async function add(files: File[]) {
    setError('')
    setChecking(true)
    const next = [...items]
    let current = ''
    try {
      for (const file of files) {
        current = file.name
        const duplicate = next.some(
          ({ file: prev }) =>
            prev.name === file.name &&
            prev.size === file.size &&
            prev.lastModified === file.lastModified,
        )
        if (!duplicate) next.push(await prepareFile(file))
      }
      change(next)
    } catch (e) {
      setError(
        msg('notice.context', {
          context: current,
          reason: errorNotice(e, 'error.readFile'),
        }),
      )
    } finally {
      setChecking(false)
    }
  }

  return (
    <>
      {items.length > 0 && (
        <ul className="material-files" aria-label={t('attachments.pending')}>
          {items.map(({ file }, index) => (
            <li key={file.name + '-' + index}>
              <IconPaperclipOutlineRegular size={15} />
              <span title={file.name}>{file.name}</span>
              <small>
                {file.size < 1024
                  ? file.size + ' B'
                  : (file.size / 1024).toFixed(1) + ' KiB'}
              </small>
              <Button
                type="button"
                size="sm"
                disabled={busy}
                aria-label={t('attachments.remove') + ' ' + file.name}
                onClick={() => {
                  setError('')
                  change(items.filter((_, i) => i !== index))
                }}
              >
                <IconCloseOutlineRegular size={14} />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert">{t.message(error)}</p>}
      <div className="material-actions">
        <input
          ref={input}
          type="file"
          multiple
          hidden
          disabled={busy}
          accept=".xlsx,.xls,.csv,.md,.markdown,.txt"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
            e.target.value = ''
            if (files.length) void add(files)
          }}
        />
        <Button
          size="sm"
          type="button"
          className="material-add"
          disabled={busy}
          icon={<IconPaperclipOutlineRegular />}
          onClick={() => input.current?.click()}
        >
          {t('attachments.add')}
        </Button>
        <Tooltip label={t('attachments.limit')} side="top" portal openOnClick>
          <button
            type="button"
            className="material-formats"
            aria-label={t('attachments.help')}
          >
            <span>{t('attachments.types')}</span>
            <IconQuestionOutlineRegular size={15} />
          </button>
        </Tooltip>
        {children}
      </div>
    </>
  )
}
