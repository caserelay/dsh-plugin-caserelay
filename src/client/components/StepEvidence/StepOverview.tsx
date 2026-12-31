import { useTranslation } from '@/client/i18n'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { StepDetails } from '@/client/components/StepEvidence/StepDetails'
import type { StepOverviewProps } from '@/types/ui/stepEvidence'

export function StepOverview({ rows, available, select }: StepOverviewProps) {
  const t = useTranslation()
  return (
    <ol className="step-overview">
      {rows.map((row) => (
        <li key={row.step}>
          <Button size="sm" onClick={() => select(row.step)}>
            {t('steps.number', { step: row.step })}
          </Button>
          <dl className="step-details">
            <StepDetails {...row} />
          </dl>
          {row.notRun ? null : available.includes(row.step) ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => select(row.step)}
            >
              {t('steps.view')}
            </Button>
          ) : (
            <span>{t('steps.noImage')}</span>
          )}
        </li>
      ))}
    </ol>
  )
}
