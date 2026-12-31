import { useTranslation } from '@/client/i18n'
import { Disclosure } from '@/client/components/Disclosure'
import { PromptPreview } from './PromptPreview'
import type { ExecutionPromptProps } from '@/types/ui/execution'

export function ExecutionPrompt({
  value,
  onChange,
  disabled,
  tasks,
  runId,
  batch,
}: ExecutionPromptProps) {
  const t = useTranslation()
  return (
    <>
      <label className="extra-prompt">
        <span>
          {t('run.instructions')}
          {tasks.length > 1 ? (
            <small>{t('run.bothHint')}</small>
          ) : (
            batch && <small>{t('run.batchHint')}</small>
          )}
        </span>
        <textarea
          rows={2}
          disabled={disabled}
          placeholder={t('run.placeholder')}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
      <Disclosure
        title={batch ? t('run.previewFirst') : t('run.preview')}
        disabled={!tasks.length}
      >
        {tasks.map((task) => (
          <div key={task.platform}>
            {tasks.length > 1 && (
              <strong>
                {t(
                  task.platform === 'pc'
                    ? 'platform.desktop'
                    : 'platform.mobile',
                )}
              </strong>
            )}
            <PromptPreview
              task={{ ...task, extraPrompt: value }}
              runId={runId}
            />
          </div>
        ))}
      </Disclosure>
    </>
  )
}
