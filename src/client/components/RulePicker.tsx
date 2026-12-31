import { useTranslation } from '@/client/i18n'
import { useState } from 'react'
import { resolveRules } from '@/shared/rules'
import { useCatalog } from '@/client/hooks/useCases'
import { FilterMenu } from './FilterMenu'
import { RulePreview } from './RulePreview'
import type { RuleMap } from '@/types/cases'

export function RuleList({ rules }: { rules?: RuleMap }) {
  return Object.entries(rules ?? {}).map(([key, rule]) => (
    <RulePreview key={key} folder={key} rule={rule} />
  ))
}

export function useAdditionalRules() {
  const { library } = useCatalog()
  const [value, onChange] = useState<string[]>([])
  const invalid = value.some((key) => !library.some((r) => r.key === key))
  return {
    picker: { value, onChange },
    invalid,
    extra: invalid ? undefined : resolveRules(value, library),
  }
}

export function RulePicker({
  label: customLabel,
  value,
  onChange,
}: {
  label?: string
  value: string[]
  onChange: (keys: string[]) => void
}) {
  const t = useTranslation()
  const { library, loading } = useCatalog()
  const options = library.map(({ key, title }) => ({
    id: key,
    label: title + ' · ' + key,
  }))
  const missing = value.filter((key) => !library.some((r) => r.key === key))
  if (!options.length && !value.length && !customLabel) return null
  const label = customLabel ?? t('run.extraRules')
  return (
    <div className="rule-picker">
      <span>{label}</span>
      {options.length || value.length ? (
        <FilterMenu
          multiple
          label={label}
          placeholder={t('rule.select')}
          value={value}
          onChange={onChange}
          options={options.concat(
            missing.map((id) => ({
              id,
              label: t('rule.unreadable') + ' ' + id,
            })),
          )}
        />
      ) : (
        <small>{loading ? t('common.loading') : t('rule.addHint')}</small>
      )}
      {value.map((key) => {
        const rule = library.find((file) => file.key === key)
        return rule ? (
          <RulePreview key={key} folder={key} rule={rule} />
        ) : (
          <small key={key} role="alert">
            {t('rule.missing', { key })}
          </small>
        )
      })}
    </div>
  )
}
