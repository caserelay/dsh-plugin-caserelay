import { useTranslation } from '@/client/i18n'
import { Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import type { StepDetailsProps } from '@/types/ui/stepEvidence'

const tones = { PASS: 'success', FAIL: 'danger', BLOCKED: 'warning' } as const

export function StepDetails({
  action,
  expected,
  result,
  notRun,
}: StepDetailsProps) {
  const t = useTranslation()
  return (
    <>
      <dt>{t('section.actions')}</dt>
      <dd>{action || t('steps.unrecorded')}</dd>
      <dt>{t('section.expected')}</dt>
      <dd>{expected || t('steps.unrecorded')}</dd>
      <dt>{t('steps.actual')}</dt>
      <dd>
        {notRun ? (
          <Tag tone="neutral">{t('status.notRun')}</Tag>
        ) : result ? (
          <>
            <Tag tone={tones[result.status]}>
              {result.status === 'BLOCKED'
                ? t('status.blocked')
                : result.status}
            </Tag>{' '}
            {result.actual}
          </>
        ) : (
          t('steps.empty')
        )}
      </dd>
    </>
  )
}
