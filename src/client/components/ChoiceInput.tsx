import { useTranslation } from '@/client/i18n'
import {
  Button,
  IconChevronDownOutlineRegular,
  IconCloseFillRegular,
  IconCloseOutlineRegular,
  Input,
  Menu,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useId, useRef, useState } from 'react'
import { FieldLabel } from '@/client/components/FieldHelp'
import { appendTags } from '@/client/utils/caseTags'
import type { ChoiceInputProps } from '@/types/ui/cases'

export function ChoiceInput({
  label,
  help,
  placeholder,
  options,
  value,
  onChange,
  folder,
  tags,
  disabled,
}: ChoiceInputProps) {
  const t = useTranslation()
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [mode, setMode] = useState<'closed' | 'all' | 'filter'>('closed')
  const name = value.trim()
  const query = name.toLowerCase()
  const choices =
    mode === 'filter' && query
      ? options.filter((option) => option.label.toLowerCase().includes(query))
      : options
  const canCreate =
    !folder &&
    mode === 'filter' &&
    name.length > 0 &&
    !choices.some((option) => option.id === name) &&
    !tags?.values.includes(name)
  const open =
    !disabled && mode !== 'closed' && (canCreate || choices.length > 0)
  const clearable =
    !folder && !disabled && (value.length > 0 || !!tags?.values.length)
  const close = () => setMode('closed')

  function commit() {
    if (!tags) return
    tags.onChange(appendTags(tags.values, value))
    onChange('')
  }

  function select(option: string) {
    if (tags) {
      const { values } = tags
      tags.onChange(
        values.includes(option)
          ? values.filter((tag) => tag !== option)
          : [...values, option],
      )
      onChange('')
      setMode('all')
    } else {
      if (option !== value) onChange(option)
      close()
    }
    input.current?.focus()
  }

  function updateInput(text: string) {
    if (folder) text = text.trim().toLowerCase()
    if (tags) {
      const end = Math.max(text.lastIndexOf(','), text.lastIndexOf('，'))
      if (end >= 0) {
        tags.onChange(appendTags(tags.values, text.slice(0, end)))
        text = text.slice(end + 1).trimStart()
      }
    }
    if (value !== text) onChange(text)
    setMode('filter')
  }

  return (
    <div className="choice-field">
      {help ? (
        <FieldLabel htmlFor={id} heading={label} description={help} />
      ) : (
        <label htmlFor={id}>
          {label}
          {folder && <i aria-hidden="true">*</i>}
        </label>
      )}
      <Menu
        className={tags ? 'choice-picker choice-tags' : 'choice-picker'}
        listClassName="caserelay-field-menu"
        portal
        minWidthFromAnchor
        maxVisibleRows={6}
        open={open}
        selectedId={tags || canCreate ? undefined : value}
        selectedIds={tags?.values}
        items={
          canCreate
            ? [...choices, { id: name, label: t('choice.create', { name }) }]
            : choices
        }
        onSelect={select}
        onClose={close}
        anchor={
          <>
            {tags?.values.map((tag) => (
              <button
                key={tag}
                className="choice-tag"
                type="button"
                disabled={disabled}
                aria-label={t('choice.remove') + ' ' + tag}
                onClick={() => {
                  tags.onChange(
                    tags.values.filter((current) => current !== tag),
                  )
                  input.current?.focus()
                }}
              >
                <span>{tag}</span>
                <IconCloseOutlineRegular size={13} />
              </button>
            ))}
            <Input
              id={id}
              ref={input}
              required={folder}
              disabled={disabled}
              autoComplete="off"
              spellCheck={false}
              placeholder={
                tags?.values.length ? t('choice.another') : placeholder
              }
              className="choice-input"
              aria-haspopup="menu"
              aria-expanded={open}
              value={value}
              onClick={() => setMode('all')}
              onChange={(e) => updateInput(e.target.value)}
              onBlur={(e) => {
                // 下拉菜单挂在表单外，选中候选项前不要把搜索词当作新标签。
                if (
                  tags &&
                  value &&
                  !e.relatedTarget?.closest('[role="menu"]') &&
                  !e.currentTarget
                    .closest('.choice-picker')
                    ?.contains(e.relatedTarget)
                )
                  commit()
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return
                if (e.key === 'Tab' || e.key === 'Home' || e.key === 'End') {
                  e.stopPropagation()
                  if (e.key === 'Tab') {
                    commit()
                    close()
                  }
                } else if (!open && options.length && e.key === 'ArrowDown') {
                  e.preventDefault()
                  setMode('all')
                } else if ((open || !folder) && e.key === 'Enter') {
                  e.preventDefault()
                  commit()
                  close()
                } else if (
                  e.key === 'Backspace' &&
                  !value &&
                  tags?.values.length
                ) {
                  tags.onChange(tags.values.slice(0, -1))
                }
              }}
            />
            {clearable && (
              <Button
                type="button"
                size="sm"
                className="choice-clear"
                aria-label={t('choice.clear', { label })}
                title={t('choice.clear', { label })}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  tags?.onChange([])
                  onChange('')
                  close()
                  input.current?.focus()
                }}
              >
                <IconCloseFillRegular size={15} />
              </Button>
            )}
            {options.length > 0 && (
              <Button
                size="sm"
                className="choice-toggle"
                disabled={disabled}
                aria-label={t('choice.select', { label })}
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
