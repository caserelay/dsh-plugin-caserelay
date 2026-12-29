import {
  Button,
  IconChevronDownOutlineRegular,
  IconChevronUpOutlineRegular,
  IconPlusOutlineRegular,
  IconQuestionOutlineRegular,
  IconTrashOutlineRegular,
  Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useId, useLayoutEffect, useRef } from 'react'
import type { Step } from '@/types/cases'
import type { StepEditorProps } from '@/types/ui/cases'

const hints: Record<string, string> = {
  测试目标: '这条用例要验证什么？',
  前置条件: '开始前的账号、权限和页面状态',
  测试数据: '执行时需要的输入值或样例数据',
  取证要点: '需要截图或记录的关键状态',
  数据清理: '测试结束后需要恢复的数据或状态',
}

const descriptions: Record<string, string> = {
  测试目标: '说明要验证的业务规则。\n例如，修改待办标题后，完成状态保持不变。',
  前置条件:
    '写明开始前需要的账号、数据状态及准备方法。\n例如，在隔离会话中打开 TodoMVC，确认列表为空。若已有其他待办且无法隔离，停止执行并说明原因。',
  测试数据:
    '列出执行时要用的具体数据。步骤中已写清的内容可以省略。\n例如，原标题为「写邮件」，新标题为「发送周报」。',
  操作步骤与预期结果:
    '每一步写清做什么，以及操作后能看到什么。\n例如，勾选「写邮件」后，该项显示删除线，未完成数量减 1。',
  取证要点:
    '说明在哪一步截图，以及截图中要能看清哪些信息。\n例如，勾选后同时截取待办标题、复选框和底部计数。',
  数据清理:
    '写明取证后如何还原本次变更并复核，失败或阻塞时也要清理。\n例如，只删除本次新增的待办，刷新确认没有残留，再关闭会话。',
  待确认事项:
    '列出仍需确认的规则或缺少的资料。\n例如，标题最多允许输入多少个字符？',
}

function FieldHelp({ heading }: { heading: string }) {
  const description = descriptions[heading]
  if (typeof description !== 'string') return null
  return (
    <Tooltip label={description} side="top" maxWidth={300} portal openOnClick>
      <button
        type="button"
        className="editor-help"
        aria-label={heading + '填写说明'}
      >
        <IconQuestionOutlineRegular size={16} />
      </button>
    </Tooltip>
  )
}

export function StepEditor({ outline, update }: StepEditorProps) {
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
                <label htmlFor={fieldId}>{heading}</label>
                <FieldHelp heading={heading} />
              </div>
              <textarea
                id={fieldId}
                rows={heading === '测试目标' ? 1 : 2}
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
            aria-label="操作步骤与预期结果"
          >
            <header>
              <div className="editor-field-title">
                <h3>
                  操作步骤与预期结果<i aria-hidden="true">*</i>
                </h3>
                <FieldHelp heading="操作步骤与预期结果" />
              </div>
              <span>共 {steps.length} 步</span>
            </header>
            {steps.map((step, i) => (
              <div
                className="editor-step"
                key={i}
                role="group"
                aria-label={'第 ' + (i + 1) + ' 步'}
              >
                <span className="editor-step-number">{i + 1}</span>
                {(['action', 'expected'] as const).map((key, column) => (
                  <label key={key}>
                    {key === 'action' ? '操作' : '预期结果'}
                    <textarea
                      required
                      rows={1}
                      ref={(el) => {
                        inputs.current[i * 2 + column] = el
                      }}
                      placeholder={
                        key === 'action' ? '输入操作指令' : '输入可核对的结果'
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
                    title="上移"
                    aria-label="上移"
                    disabled={!i}
                    onClick={() => move(i, -1)}
                  >
                    <IconChevronUpOutlineRegular />
                  </Button>
                  <Button
                    size="sm"
                    title="下移"
                    aria-label="下移"
                    disabled={i === steps.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <IconChevronDownOutlineRegular />
                  </Button>
                  <Button
                    size="sm"
                    title="在下方插入一步"
                    aria-label="在下方插入一步"
                    onClick={() => insert(i + 1)}
                  >
                    <IconPlusOutlineRegular />
                  </Button>
                  <Button
                    size="sm"
                    className="remove-step"
                    title="删除"
                    aria-label="删除"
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
                添加步骤
              </Button>
              <span>
                按 Enter 切换到下一项，填完最后一项后按 Enter 新增一步
              </span>
            </footer>
          </section>
        )
      })}
    </div>
  )
}
