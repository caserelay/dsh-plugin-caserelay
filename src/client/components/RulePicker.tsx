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
  const { library, loading } = useCatalog()
  const options = library.map(({ key, title }) => ({
    id: key,
    label: title + ' · ' + key,
  }))
  const missing = value.filter((key) => !library.some((r) => r.key === key))
  if (!options.length && !value.length && !customLabel) return null
  const label = customLabel ?? '追加规则集'
  return (
    <div className="rule-picker">
      <span>{label}</span>
      {options.length || value.length ? (
        <FilterMenu
          multiple
          label={label}
          placeholder="选择业务规则（可多选）"
          value={value}
          onChange={onChange}
          options={options.concat(
            missing.map((id) => ({ id, label: '无法读取 · ' + id })),
          )}
        />
      ) : (
        <small>
          {loading ? '正在读取…' : '可在「用例 → 业务规则」中创建规则。'}
        </small>
      )}
      {value.map((key) => {
        const rule = library.find((file) => file.key === key)
        return rule ? (
          <RulePreview key={key} folder={key} rule={rule} />
        ) : (
          <small key={key} role="alert">
            无法读取 {key}，请重新选择。
          </small>
        )
      })}
    </div>
  )
}
