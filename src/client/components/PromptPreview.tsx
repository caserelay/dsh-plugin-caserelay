import { acceptanceSections } from '@/client/dsh/acceptance'
import type { Acceptance } from '@/types/execution'

export function PromptPreview({
  task,
  runId = '本次任务编号',
}: {
  task: Acceptance
  runId?: string
}) {
  return (
    <div className="prompt-preview">
      {acceptanceSections(runId, task).map(({ heading, prefix, text }) => (
        <section key={heading ?? prefix}>
          {heading ?? prefix?.trim().replace(/：$/, '')}：{text}
        </section>
      ))}
    </div>
  )
}
