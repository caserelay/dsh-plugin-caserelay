import { useTranslation, type Translate } from '@/client/i18n'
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
import type { Job, JobRow, TaskCardProps } from '@/types/jobs'

interface TaskDetailsProps extends TaskCardProps {
  defaultOpen: boolean
  caseLink: (row: JobRow, sequence: number) => ReactNode
}

function TaskRules({ job }: { job: Job }) {
  const t = useTranslation()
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
              <small>{t('rule.all', { count: matches.length })}</small>
            ) : (
              <details>
                <summary>
                  {t('rule.some', {
                    count: matches.length,
                    total: job.rows.length,
                  })}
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

function rowLabel(t: Translate, row: JobRow, stopped: boolean) {
  if (row.status) return t.outcome({ status: row.status })
  if (row.reason) return t('status.skipped')
  if (row.run) return stopped ? t('status.stopping') : t('status.sent')
  return stopped ? t('status.notRun') : t('status.pending')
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
  const t = useTranslation()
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
        {toggle('cases', t('task.cases'), job.rows.length)}
        {ruleCount > 0 && toggle('rules', t('rule.list'), ruleCount)}
        {prompt && toggle('prompt', t('run.instructions'))}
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
                        {rowLabel(t, row, job.state === 'stopped')}
                      </Tag>
                    )}
                  </div>
                  <small>{row.path}</small>
                  {row.reason && <small>{t.record(row.reason)}</small>}
                </div>
                {row.status && !report && <small>{t('task.noReport')}</small>}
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
                    {open ? t('task.hide') : t('task.show')}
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
