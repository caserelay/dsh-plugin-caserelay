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
  return (
    <div className="step-switch" role="group" aria-label="选择步骤">
      {preconditionBlocked && (
        <Button
          size="sm"
          aria-pressed={current === 'precondition'}
          variant={current === 'precondition' ? 'primary' : 'outline'}
          onClick={() => select('precondition')}
        >
          <StateDot state="warning" size={8} />
          前置条件
        </Button>
      )}
      {rows.map(({ step, result, notRun }) => (
        <Button
          size="sm"
          key={step}
          aria-pressed={current === step}
          aria-busy={requested === step && current !== step}
          title={notRun ? '未执行' : (result?.status ?? '暂无记录')}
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
          第 {step} 步{notRun && ' · 未执行'}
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
          全部步骤
        </Button>
      )}
    </div>
  )
}
