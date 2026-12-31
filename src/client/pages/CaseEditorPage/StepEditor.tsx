import { useTranslation } from '@/client/i18n'
import {
  Button,
  IconChevronDownOutlineRegular,
  IconChevronUpOutlineRegular,
  IconPlusOutlineRegular,
  IconTrashOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useId, useLayoutEffect, useRef } from 'react'
import { FieldHelp } from '@/client/components/FieldHelp'
import type { Step } from '@/types/cases'
import type { StepEditorProps } from '@/types/ui/cases'

export function StepEditor({ outline, update }: StepEditorProps) {
  const t = useTranslation()
  const hints: Record<string, string> = {
    测试目标: t('editor.goalHint'),
    前置条件: t('editor.preconditionsHint'),
    测试数据: t('editor.dataHint'),
    取证要点: t('editor.evidenceHint'),
    数据清理: t('editor.cleanupHint'),
  }

  const descriptions: Record<string, string> = {
    测试目标: t('editor.goalHelp'),
    前置条件: t('editor.preconditionsHelp'),
    测试数据: t('editor.dataHelp'),
    操作步骤与预期结果: t('editor.stepsHelp'),
    取证要点: t('editor.evidenceHelp'),
    数据清理: t('editor.cleanupHelp'),
    待确认事项: t('editor.questionsHelp'),
  }
  const { steps, sections } = outline
  const editorId = useId()
  const inputs = useRef<(HTMLTextAreaElement | null)[]>([])
  const pending = useRef<number | null>(null)

  useLayoutEffect(() => {
    if (pending.current === null) return
    inputs.current[pending.current]?.focus()
    pending.current = null
  }, [steps])

  function change(next: Step[], focusRow?: number) {
    if (focusRow !== undefined) pending.current = focusRow * 2
    update({ ...outline, steps: next })
  }
  function move(index: number, offset: number) {
    const next = steps.slice()
    const [step] = next.splice(index, 1)
    next.splice(index + offset, 0, step)
    change(next, index + offset)
  }
  function insert(index: number) {
    const next = steps.slice()
    next.splice(index, 0, { action: '', expected: '' })
    change(next, index)
  }
  function advance(index: number, key: keyof Step) {
    const step = steps[index]
    if (key === 'action') inputs.current[index * 2 + 1]?.focus()
    else if (!step.action.trim()) inputs.current[index * 2]?.focus()
    else if (step.expected.trim()) {
      if (index === steps.length - 1) insert(steps.length)
      else inputs.current[(index + 1) * 2]?.focus()
    }
  }

  return (
    <div className="step-editor">
      {sections.map((section, index) => {
        const { heading, content } = section
        if (heading === '预期结果') return null
        const fieldId = editorId + '-' + index
        if (heading !== '操作步骤')
          return (
            <div key={heading}>
              <div className="editor-field-title">
                <label htmlFor={fieldId}>{t.section(heading)}</label>
                <FieldHelp
                  heading={t.section(heading)}
                  description={descriptions[heading]}
                />
              </div>
              <textarea
                id={fieldId}
                rows={2}
                placeholder={hints[heading]}
                value={content.replace(/\r?\n\r?\n$/, '').replace(/^\r?\n/, '')}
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
            </div>
          )
        return (
          <section
            key={heading}
            className="editor-steps"
            aria-label={t('editor.steps')}
          >
            <header>
              <div className="editor-field-title">
                <h3>
                  {t('editor.steps')}
                  <i aria-hidden="true">*</i>
                </h3>
                <FieldHelp
                  heading={t('editor.steps')}
                  description={descriptions.操作步骤与预期结果}
                />
              </div>
              <span>{t('common.steps', { count: steps.length })}</span>
            </header>
            {steps.map((step, i) => (
              <div
                className="editor-step"
                key={i}
                role="group"
                aria-label={t('steps.number', { step: i + 1 })}
              >
                <span className="editor-step-number">
                  {t('steps.number', { step: i + 1 })}
                </span>
                {(['action', 'expected'] as const).map((key, column) => (
                  <label key={key}>
                    {key === 'action'
                      ? t('editor.action')
                      : t('section.expected')}
                    <textarea
                      required
                      rows={2}
                      ref={(el) => {
                        inputs.current[i * 2 + column] = el
                      }}
                      placeholder={
                        key === 'action'
                          ? t('editor.actionHint')
                          : t('editor.expectedHint')
                      }
                      value={step[key]}
                      onChange={(e) => {
                        // Markdown 中的每个步骤占一行，长文本由输入框自动折行。
                        const text = e.target.value.replace(/[\r\n]+/g, ' ')
                        change(
                          steps.map((s, n) =>
                            i === n ? { ...s, [key]: text } : s,
                          ),
                        )
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter' || e.nativeEvent.isComposing)
                          return
                        e.preventDefault()
                        if (!e.repeat) advance(i, key)
                      }}
                    />
                  </label>
                ))}
                <div className="step-tools">
                  <Button
                    size="sm"
                    title={t('editor.up')}
                    aria-label={t('editor.up')}
                    disabled={!i}
                    onClick={() => move(i, -1)}
                  >
                    <IconChevronUpOutlineRegular />
                  </Button>
                  <Button
                    size="sm"
                    title={t('editor.down')}
                    aria-label={t('editor.down')}
                    disabled={i === steps.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <IconChevronDownOutlineRegular />
                  </Button>
                  <Button
                    size="sm"
                    title={t('editor.insert')}
                    aria-label={t('editor.insert')}
                    onClick={() => insert(i + 1)}
                  >
                    <IconPlusOutlineRegular />
                  </Button>
                  <Button
                    size="sm"
                    className="remove-step"
                    title={t('common.delete')}
                    aria-label={t('common.delete')}
                    disabled={steps.length === 1}
                    onClick={() =>
                      change(
                        steps.filter((_, n) => i !== n),
                        Math.min(i, steps.length - 2),
                      )
                    }
                  >
                    <IconTrashOutlineRegular />
                  </Button>
                </div>
              </div>
            ))}
            <footer>
              <Button
                size="sm"
                icon={<IconPlusOutlineRegular />}
                onClick={() => insert(steps.length)}
              >
                {t('editor.add')}
              </Button>
              <span>{t('editor.enter')}</span>
            </footer>
          </section>
        )
      })}
    </div>
  )
}
