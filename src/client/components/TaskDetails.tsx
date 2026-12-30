import {
  Button,
  IconChevronDownOutlineRegular,
  IconChevronUpOutlineRegular,
  Tag,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useState, type ReactNode } from 'react'
import { CaseMarkdown } from './CaseMarkdown'
import { ReportStatus } from './ReportBody'
import { TaskResult } from './TaskResult'
import { canRerun, jobPrompt, jobTask, runnable } from '@/shared/jobs'
import { outcomes } from '@/shared/reports'
import type { Job, JobRow, TaskCardProps } from '@/types/jobs'

interface TaskDetailsProps extends TaskCardProps {
  defaultOpen: boolean
  caseLink: (row: JobRow, sequence: number) => ReactNode
}

function TaskRules({ job }: { job: Job }) {
  // 按任务快照标注每条规则的适用范围，跳过的用例不参与分配。
  const tasks = runnable(job).map((row) => jobTask(job, row.task!))
  return (
    <div className="task-rules">
      {Object.entries(job.rules ?? {}).map(([key, rule]) => {
        const matches = tasks.filter((task) => task.rules?.[key])
        return (
          <section key={key}>
            <header>
              <strong>{rule.title}</strong>
              <code>{key}</code>
            </header>
            {matches.length === job.rows.length ? (
              <small>适用于全部 {matches.length} 条用例</small>
            ) : (
              <details>
                <summary>
                  适用用例（{matches.length} / {job.rows.length}）
                </summary>
                {matches.map((task) => (
                  <small key={task.path}>{task.path}</small>
                ))}
              </details>
            )}
            <CaseMarkdown text={rule.body} />
          </section>
        )
      })}
    </div>
  )
}

function rowLabel(row: JobRow, stopped: boolean) {
  if (row.status) return outcomes[row.status]
  if (row.reason) return '跳过'
  if (row.run) return stopped ? '终止中' : '已提交'
  return stopped ? '未执行' : '待执行'
}

type Panel = 'cases' | 'rules' | 'prompt'
export function TaskDetails({
  job,
  index,
  queue,
  session,
  defaultOpen,
  caseLink,
}: TaskDetailsProps) {
  const [selection, setPanel] = useState<Panel | null>()
  const panel =
    selection === undefined ? (defaultOpen ? 'cases' : null) : selection
  const [expanded, setExpanded] = useState<string | null>()
  const lastResult = job.rows.filter((row) => row.status).at(-1)
  const autoOpen =
    job.state === 'paused' && lastResult && canRerun(lastResult.status)
      ? lastResult.path
      : undefined
  const prompt = jobPrompt(job)
  const ruleCount = Object.keys(job.rules ?? {}).length
  const { reports } = queue.snapshot()

  function toggle(key: Panel, label: string, count?: number) {
    const open = key === panel
    return (
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setPanel(open ? null : key)}
      >
        {label}
        {count !== undefined && <span>{count}</span>}
        {open ? (
          <IconChevronUpOutlineRegular size={14} />
        ) : (
          <IconChevronDownOutlineRegular size={14} />
        )}
      </button>
    )
  }

  return (
    <div className="task-details">
      <div className="task-sections">
        {toggle('cases', '用例明细', job.rows.length)}
        {ruleCount > 0 && toggle('rules', '业务规则', ruleCount)}
        {prompt && toggle('prompt', '追加提示词')}
      </div>
      {panel === 'rules' && <TaskRules job={job} />}
      {panel === 'prompt' && <p className="task-text">{prompt}</p>}
      {panel === 'cases' &&
        job.rows.map((row, rowIndex) => {
          const report = row.run && reports[row.run.id]
          const open =
            (expanded === undefined ? autoOpen : expanded) === row.path
          return (
            <div className="task-item" key={row.path}>
              <header>
                <div className="task-case">
                  <div>
                    {caseLink(row, rowIndex + 1)}
                    {report ? (
                      <ReportStatus report={report} />
                    ) : (
                      <Tag tone={row.run ? 'info' : 'neutral'}>
                        {rowLabel(row, job.state === 'stopped')}
                      </Tag>
                    )}
                  </div>
                  <small>{row.path}</small>
                  {row.reason && <small>{row.reason}</small>}
                </div>
                {row.status && !report && <small>无关联报告</small>}
                {row.status && row.run && report && (
                  <Button
                    size="sm"
                    variant="outline"
                    aria-expanded={open}
                    icon={
                      open ? (
                        <IconChevronUpOutlineRegular />
                      ) : (
                        <IconChevronDownOutlineRegular />
                      )
                    }
                    onClick={() => setExpanded(open ? null : row.path)}
                  >
                    {open ? '收起结果' : '查看结果'}
                  </Button>
                )}
              </header>
              {row.status && row.run && report && open && (
                <TaskResult
                  key={row.run.id}
                  queue={queue}
                  session={session}
                  row={row}
                  report={report}
                  history={index.byReport.get(row.run.id)}
                  showStatus={false}
                />
              )}
            </div>
          )
        })}
    </div>
  )
}
