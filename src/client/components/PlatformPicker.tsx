import { useTranslation } from '@/client/i18n'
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
  const t = useTranslation()
  return (
    <div
      className="platform-picker"
      role="group"
      aria-label={t('case.platform')}
    >
      {platformOptions.map((platform) => (
        <Checkbox
          key={platform}
          label={
            platform === 'pc' ? t('platform.desktop') : t('platform.mobile')
          }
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
      {!value.length && <span role="alert">{t('error.platformRequired')}</span>}
    </div>
  )
}
