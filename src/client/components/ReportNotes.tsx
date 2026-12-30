import { IconWarningOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { describeExecutionError } from '@/client/utils/evidence'
import type { ReactNode } from 'react'
import type { Report } from '@/types/reports'

export function PlannedSteps({ report }: { report: Report }) {
  if (!report.actions.length) return null
  return (
    <details className="planned-steps">
      <summary>查看计划步骤（{report.actions.length}）</summary>
      <ol>
        {report.actions.map((action, index) => (
          <li key={index}>
            {action}
            <small>预期结果 · {report.expected[index]}</small>
          </li>
        ))}
      </ol>
    </details>
  )
}

export function ExecutionIssue({
  report,
  controls,
}: {
  report: Report
  controls?: ReactNode
}) {
  const { title, detail } = describeExecutionError(report.text)
  return (
    <div className="report-issue">
      <IconWarningOutlineRegular size={16} aria-hidden="true" />
      <div>
        <div className="issue-message">
          <strong>{title}</strong>
          <span>本轮未收到步骤结果，无法判定用例是否通过。</span>
          {controls}
        </div>
        {detail && (
          <details>
            <summary>错误详情</summary>
            {report.tool && <small>执行工具 · {report.tool}</small>}
            <code>{detail}</code>
          </details>
        )}
        <PlannedSteps report={report} />
      </div>
    </div>
  )
}
