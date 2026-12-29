import { Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import type { StepDetailsProps } from '@/types/ui/stepEvidence'

const tones = { PASS: 'success', FAIL: 'danger', BLOCKED: 'warning' } as const

export function StepDetails({
  action,
  expected,
  result,
  notRun,
}: StepDetailsProps) {
  return (
    <>
      <dt>操作步骤</dt>
      <dd>{action || '未记录'}</dd>
      <dt>预期结果</dt>
      <dd>{expected || '未记录'}</dd>
      <dt>实际结果</dt>
      <dd>
        {notRun ? (
          <Tag tone="neutral">未执行</Tag>
        ) : result ? (
          <>
            <Tag tone={tones[result.status]}>
              {result.status === 'BLOCKED' ? '阻塞' : result.status}
            </Tag>{' '}
            {result.actual}
          </>
        ) : (
          '暂无记录'
        )}
      </dd>
    </>
  )
}
