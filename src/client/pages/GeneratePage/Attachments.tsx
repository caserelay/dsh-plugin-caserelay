import {
  Button,
  IconCloseOutlineRegular,
  IconPaperclipOutlineRegular,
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
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')

  async function add(files: File[]) {
    setError('')
    setChecking(true)
    const next = [...items]
    try {
      for (const file of files) {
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
      setError(e instanceof Error ? e.message : '无法读取附件。')
    } finally {
      setChecking(false)
    }
  }

  return (
    <>
      {items.length > 0 && (
        <ul className="material-files" aria-label="待发送附件">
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
                aria-label={'移除附件 ' + file.name}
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
      {error && <p role="alert">{error}</p>}
      <div className="material-actions">
        <input
          ref={input}
          type="file"
          multiple
          hidden
          disabled={busy}
          accept=".md,.markdown,.txt"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
            e.target.value = ''
            if (files.length) void add(files)
          }}
        />
        <Button
          size="sm"
          type="button"
          variant="outline"
          disabled={busy}
          icon={<IconPaperclipOutlineRegular />}
          onClick={() => input.current?.click()}
        >
          添加附件
        </Button>
        <span>Markdown / TXT · UTF-8 · 单个文件 ≤ 256 KiB</span>
        {children}
      </div>
    </>
  )
}
