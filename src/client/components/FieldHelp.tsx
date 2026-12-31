import { useTranslation } from '@/client/i18n'
import {
  IconQuestionOutlineRegular,
  Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives'

interface FieldHelpProps {
  heading: string
  description: string
}

export function FieldHelp({ heading, description }: FieldHelpProps) {
  const t = useTranslation()
  if (typeof description !== 'string') return null
  return (
    <Tooltip label={description} side="top" maxWidth={300} portal openOnClick>
      <button
        type="button"
        className="field-help"
        aria-label={t('field.hint', { heading })}
      >
        <IconQuestionOutlineRegular size={16} />
      </button>
    </Tooltip>
  )
}

export function FieldLabel({
  htmlFor,
  heading,
  description,
}: FieldHelpProps & { htmlFor?: string }) {
  return (
    <div className="field-title">
      {htmlFor ? (
        <label htmlFor={htmlFor}>{heading}</label>
      ) : (
        <span>{heading}</span>
      )}
      <FieldHelp heading={heading} description={description} />
    </div>
  )
}
