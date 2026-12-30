import { Checkbox } from '@deepseek-ai/dsh-client-ui-primitives'
import { platformOptions } from '@/shared/cases'

interface PlatformPickerProps {
  value: string[]
  onChange: (platforms: string[]) => void
  disabled?: boolean
}

export function PlatformPicker({
  value,
  onChange,
  disabled,
}: PlatformPickerProps) {
  return (
    <div className="platform-picker" role="group" aria-label="适用平台">
      {platformOptions.map((platform) => (
        <Checkbox
          key={platform}
          label={platform === 'pc' ? '电脑端' : '移动端'}
          checked={value.includes(platform)}
          disabled={disabled}
          onChange={(checked) =>
            onChange(
              platformOptions.filter((p) =>
                p === platform ? checked : value.includes(p),
              ),
            )
          }
        />
      ))}
      {!value.length && <span role="alert">请至少选择一个适用平台。</span>}
    </div>
  )
}
