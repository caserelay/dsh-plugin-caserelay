import { Button, Input, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import type { Step } from '@/types/cases'
import type { StepEditorProps } from '@/types/ui/cases'

export function StepEditor({ outline, update }: StepEditorProps) {
  const { steps, sections } = outline
  function change(next: Step[]) {
    update({ ...outline, steps: next })
  }
  function move(index: number, offset: number) {
    const next = steps.slice()
    const [step] = next.splice(index, 1)
    next.splice(index + offset, 0, step)
    change(next)
  }
  return (
    <div className="step-editor">
      {sections.map((section, index) => {
        const { heading, content } = section
        if (heading === '预期结果') return null
        if (heading !== '操作步骤')
          return (
            <label key={heading}>
              {heading}
              <textarea
                rows={2}
                value={content.replace(/^\r?\n/, '').replace(/\r?\n\r?\n$/, '')}
                onChange={(e) =>
                  update({
                    ...outline,
                    sections: sections.map((s, i) =>
                      i === index
                        ? { heading, content: '\n' + e.target.value + '\n\n' }
                        : s,
                    ),
                  })
                }
              />
            </label>
          )
        return (
          <section key={heading}>
            <h2>操作步骤与预期结果</h2>
            {steps.map((step, i) => (
              <div className="step-card" key={i}>
                <header>
                  <Tag tone="info">第 {i + 1} 步</Tag>
                  <div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!i}
                      onClick={() => move(i, -1)}
                    >
                      上移
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={i === steps.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      下移
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={steps.length === 1}
                      onClick={() => change(steps.filter((_, n) => i !== n))}
                    >
                      删除
                    </Button>
                  </div>
                </header>
                {(['action', 'expected'] as const).map((key) => (
                  <label key={key}>
                    {key === 'action' ? '操作' : '预期结果'}
                    <Input
                      required
                      value={step[key]}
                      onChange={(e) =>
                        change(
                          steps.map((s, n) =>
                            i === n ? { ...s, [key]: e.target.value } : s,
                          ),
                        )
                      }
                    />
                  </label>
                ))}
              </div>
            ))}
            <Button
              variant="outline"
              type="button"
              size="sm"
              onClick={() => change([...steps, { action: '', expected: '' }])}
            >
              添加步骤
            </Button>
          </section>
        )
      })}
    </div>
  )
}
