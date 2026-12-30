import { Disclosure } from '@/client/components/Disclosure'
import { PromptPreview } from './PromptPreview'
import type { ExecutionPromptProps } from '@/types/ui/execution'

export function ExecutionPrompt({
  value,
  onChange,
  disabled,
  task,
  runId,
  batch,
}: ExecutionPromptProps) {
  return (
    <>
      <label className="extra-prompt">
        <span>
          追加提示词
          {batch && <small>本批次所有用例共用</small>}
        </span>
        <textarea
          rows={2}
          disabled={disabled}
          placeholder="例如，刷新后重点核对待办顺序和完成状态。请勿填写密码或令牌。"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
      <Disclosure
        title={batch ? '查看首条用例的发送内容' : '查看发送内容'}
        disabled={!task}
      >
        {task && (
          <PromptPreview task={{ ...task, extraPrompt: value }} runId={runId} />
        )}
      </Disclosure>
    </>
  )
}
