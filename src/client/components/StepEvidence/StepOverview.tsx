import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { StepDetails } from '@/client/components/StepEvidence/StepDetails'
import type { StepOverviewProps } from '@/types/ui/stepEvidence'

export function StepOverview({ rows, available, select }: StepOverviewProps) {
  return (
    <ol className="step-overview">
      {rows.map((row) => (
        <li key={row.step}>
          <Button size="sm" onClick={() => select(row.step)}>
            第 {row.step} 步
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
              查看截图
            </Button>
          ) : (
            <span>暂无截图</span>
          )}
        </li>
      ))}
    </ol>
  )
}
