import { useTranslation } from '@/client/i18n'
import {
  Button,
  IconChecklistOutlineRegular,
  StateDot,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { StepSwitchProps } from '@/types/ui/stepEvidence'

const stepStates = { PASS: 'done', FAIL: 'error', BLOCKED: 'warning' } as const

export function StepSwitch({
  rows,
  current,
  requested,
  preconditionBlocked,
  select,
}: StepSwitchProps) {
  const t = useTranslation()
  return (
    <div className="step-switch" role="group" aria-label={t('steps.select')}>
      {preconditionBlocked && (
        <Button
          size="sm"
          aria-pressed={current === 'precondition'}
          variant={current === 'precondition' ? 'primary' : 'outline'}
          onClick={() => select('precondition')}
        >
          <StateDot state="warning" size={8} />
          {t('section.precondition')}
        </Button>
      )}
      {rows.map(({ step, result, notRun }) => (
        <Button
          size="sm"
          key={step}
          aria-pressed={current === step}
          aria-busy={requested === step && current !== step}
          title={
            notRun ? t('status.notRun') : (result?.status ?? t('steps.empty'))
          }
          variant={current === step ? 'primary' : 'outline'}
          onClick={() => select(step)}
        >
          <StateDot
            state={
              requested === step && current !== step
                ? 'ongoing'
                : result
                  ? stepStates[result.status]
                  : 'idle'
            }
            size={8}
          />
          {t('steps.number', { step })}
          {notRun && ' ' + t('status.unrunSuffix')}
        </Button>
      ))}
      {(rows.length > 1 || preconditionBlocked) && (
        <Button
          size="sm"
          className="step-all"
          icon={<IconChecklistOutlineRegular />}
          aria-pressed={current === 'all'}
          variant={current === 'all' ? 'primary' : 'ghost'}
          onClick={() => select('all')}
        >
          {t('steps.all')}
        </Button>
      )}
    </div>
  )
}
