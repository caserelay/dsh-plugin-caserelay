import { useTranslation } from '@/client/i18n'
import { textOptions } from '@/client/utils/caseFilters'
import {
  Button,
  Menu,
  IconChevronDownOutlineRegular,
  IconCloseFillRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useRef, useState } from 'react'
import type { FilterMenuProps } from '@/types/ui/common'

export function FilterMenu(props: FilterMenuProps) {
  const t = useTranslation()
  const { label, multiple, options, value, onChange } = props
  const trigger = useRef<HTMLButtonElement>(null)
  const clearable = props.clearable !== false && value.length > 0
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const choices = multiple ? options : textOptions(options)
  const items = choices.filter((option) =>
    option.label.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const all = props.placeholder ?? label
  const selected = multiple
    ? choices
        .filter((option) => value.includes(option.id))
        .map((option) => option.label)
    : []
  const display = multiple
    ? selected.length > 1
      ? selected[0] + ' +' + (selected.length - 1)
      : selected[0] || all
    : value || all
  const title = multiple
    ? selected.join(t.locale === 'zh-CN' ? '、' : ', ')
    : value
  function close() {
    setOpen(false)
    setQuery('')
  }
  return (
    <Menu
      open={open}
      align="start"
      portal
      minWidthFromAnchor
      listClassName="caserelay-field-menu"
      className={clearable ? 'filter-clearable' : undefined}
      anchor={
        <>
          <Button
            ref={trigger}
            type="button"
            variant="outline"
            size="sm"
            aria-label={title ? label + ' · ' + title : all}
            title={title || undefined}
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={() => (open ? close() : setOpen(true))}
          >
            <span className="filter-value">{display}</span>
            <IconChevronDownOutlineRegular
              className="filter-chevron"
              size={14}
            />
          </Button>
          {clearable && (
            <Button
              className="filter-clear"
              size="sm"
              aria-label={t('choice.clear', { label })}
              title={t('choice.clear', { label })}
              onClick={() => {
                if (multiple) onChange([])
                else onChange('')
                close()
                trigger.current?.focus()
              }}
            >
              <IconCloseFillRegular size={14} />
            </Button>
          )}
        </>
      }
      items={items}
      selectedIds={multiple ? value : [value]}
      maxVisibleRows={8}
      search={
        choices.length > 8
          ? {
              label: t('filter.search', { label }),
              value: query,
              onChange: setQuery,
              clearLabel: t('common.clear'),
              emptyMessage: t('filter.empty', { label }),
            }
          : undefined
      }
      onSelect={(option) => {
        if (!multiple) {
          onChange(option)
          close()
        } else {
          onChange(
            value.includes(option)
              ? value.filter((id) => id !== option)
              : [...value, option],
          )
        }
      }}
      onClose={close}
    />
  )
}
