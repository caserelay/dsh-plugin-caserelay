import {
  IconQuestionOutlineRegular,
  Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives'

interface FieldHelpProps {
  heading: string
  description: string
}

export function FieldHelp({ heading, description }: FieldHelpProps) {
  if (typeof description !== 'string') return null
  return (
    <Tooltip label={description} side="top" maxWidth={300} portal openOnClick>
      <button
        type="button"
        className="field-help"
        aria-label={heading + '填写说明'}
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
