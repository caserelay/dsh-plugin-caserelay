import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { StepGallery } from '@/client/components/StepEvidence'
import { outcomeLabel } from '@/shared/reports'
import { evidenceSummary } from '@/client/utils/evidence'
import type { TaskResultProps } from '@/types/jobs'

export function TaskResult({ queue, session, row, report }: TaskResultProps) {
  const [busy, setBusy] = useState(false)
  const [checked, setChecked] = useState(false)
  if (!report || !row.task) return <p>未读取到报告，请刷新任务。</p>
  return (
    <section className="check-result">
      <b>
        {outcomeLabel(report)} · {evidenceSummary(report).summary}
      </b>
      {report.status === 'unknown' && (
        <>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => {
              setBusy(true)
              void queue.recheck(report.batch, report.id).then(
                () => {
                  setChecked(true)
                  setBusy(false)
                },
                () => setBusy(false),
              )
            }}
          >
            {busy ? '核对中…' : '重新读取回执和截图'}
          </Button>
          {checked && !busy && (
            <p role="status">当前证据仍不完整，请核对原会话。</p>
          )}
        </>
      )}
      <StepGallery
        key={report.id}
        session={session}
        task={row.task}
        id={report.id}
        available={report.available}
        text={report.text}
        preconditionBlocked={report.preconditionBlocked}
        cleanupIssue={report.cleanupIssue}
      />
    </section>
  )
}
