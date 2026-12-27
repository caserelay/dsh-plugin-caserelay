import {
  Button,
  IconChevronDownOutlineRegular,
  Input,
  Menu,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useId, useRef, useState } from 'react'
import type { FolderInputProps } from '@/types/ui/cases'

export function FolderInput({
  label,
  placeholder,
  options,
  value,
  onChange,
  disabled,
}: FolderInputProps) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [mode, setMode] = useState<'closed' | 'all' | 'filter'>('closed')
  const choices =
    mode === 'filter' ? options.filter((name) => name.includes(value)) : options
  const open = !disabled && mode !== 'closed' && choices.length > 0
  const close = () => setMode('closed')
  return (
    <div className="folder-field">
      <label htmlFor={id}>{label}</label>
      <Menu
        className="folder-picker"
        portal
        minWidthFromAnchor
        maxVisibleRows={6}
        open={open}
        selectedId={value}
        items={choices.map((name) => ({ id: name, label: name }))}
        onSelect={(name) => {
          if (name !== value) onChange(name)
          close()
          input.current?.focus()
        }}
        onClose={close}
        anchor={
          <>
            <Input
              id={id}
              ref={input}
              required
              disabled={disabled}
              autoComplete="off"
              spellCheck={false}
              placeholder={placeholder}
              className="folder-input"
              value={value}
              onClick={() => setMode('all')}
              onChange={(e) => {
                const name = e.target.value.trim().toLowerCase()
                if (value !== name) onChange(name)
                setMode('filter')
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return
                if (e.key === 'Tab' || e.key === 'Home' || e.key === 'End') {
                  e.stopPropagation()
                  if (e.key === 'Tab') close()
                } else if (!open && options.length && e.key === 'ArrowDown') {
                  e.preventDefault()
                  setMode('all')
                } else if (open && e.key === 'Enter') {
                  e.preventDefault()
                  close()
                }
              }}
            />
            {options.length > 0 && (
              <Button
                size="sm"
                className="folder-toggle"
                disabled={disabled}
                aria-label={'选择' + label}
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={() => {
                  input.current?.focus()
                  setMode(open ? 'closed' : 'all')
                }}
              >
                <IconChevronDownOutlineRegular size={16} />
              </Button>
            )}
          </>
        }
      />
    </div>
  )
}
