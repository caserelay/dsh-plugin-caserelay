import { originalText, MessageError } from '@/shared/messages'
import { addArchiveHistory } from './archive'
import { reportId } from './reports'
import { canRerun, jobPending, jobTask, runnable } from '@/shared/jobs'
import { sameRetest, summarizeOutcomes } from '@/shared/reports'
import { sameRules } from '@/shared/rules'
import type { Acceptance } from '@/types/execution'
import type { Job, JobRow } from '@/types/jobs'
import type { Report } from '@/types/reports'

export function sameTarget(a: Acceptance, b: Acceptance) {
  return sameRules(a.rules, b.rules) && sameExecutionTarget(a, b)
}

function sameExecutionTarget(a: Acceptance, b: Acceptance) {
  return (
    a.path === b.path &&
    a.version === b.version &&
    a.platform === b.platform &&
    a.environment.name === b.environment.name &&
    a.environment.origin === b.environment.origin &&
    a.environment.version === b.environment.version
  )
}

export interface CaseHistory {
  job: Job
  task: Acceptance
  original: Report
  latest: Report
  tasks: Map<string, Acceptance>
  attempts: Report[]
  pending?: string
}

export function isException(report: Report) {
  return (
    report.status === 'failed' ||
    report.status === 'blocked' ||
    report.status === 'error'
  )
}

export function canRetest(report: Report, history?: CaseHistory) {
  return (
    isException(report) &&
    history?.latest.id === report.id &&
    !history.pending &&
    reportId.test(history.original.id) &&
    reportId.test(report.id) &&
    !!history.task.platform
  )
}

export function matchesRun(report: Report, job: Job, row: JobRow) {
  return (
    report.batch === job.id &&
    report.id === row.run?.id &&
    report.started === row.run.started &&
    report.path === row.path &&
    report.environment === row.task?.environment.name &&
    report.platform === row.task.platform &&
    sameRetest(row.retest, report.retest)
  )
}

// 历史批次只读。按原任务快照和回执编号重建关联，不按用例标题或短号合并。
export function indexRetests(jobs: Job[], reports: Record<string, Report>) {
  const byReport = new Map<string, CaseHistory>()
  const originals = new Map<string, Job>()
  const children = new Map<string, { job: Job; row: JobRow }[]>()
  for (const job of jobs) {
    if (!job.rows[0].retest) originals.set(job.id, job)
    for (const row of runnable(job)) {
      if (row.retest) {
        const key = row.retest.previous
        const group = children.get(key) ?? []
        group.push({ job, row })
        children.set(key, group)
        continue
      }
      const report = row.run && reports[row.run.id]
      if (!report || !matchesRun(report, job, row)) continue
      const task = jobTask(job, row.task!)
      byReport.set(report.id, {
        job,
        task,
        original: report,
        latest: report,
        tasks: new Map([[report.id, task]]),
        attempts: [report],
      })
    }
  }

  // 按上一份报告追溯多轮复测和单条重跑，结果不依赖任务目录的读取顺序。
  for (const [id, history] of byReport) {
    const { original, latest, task } = history
    if (
      id !== latest.id ||
      !(isException(latest) || latest.status === 'unknown')
    )
      continue
    const next = children.get(id) ?? []
    next.sort((a, b) => a.job.created - b.job.created)
    for (const { job, row } of next) {
      const link = row.retest!
      if (link.batch !== original.batch || link.original !== original.id)
        continue
      const target = jobTask(job, row.task!)
      if (job.rerunOf) {
        // 重新执行沿用上一轮的规则，复测时可能已换过规则。
        if (
          !canRerun(latest.status) ||
          job.rerunOf !== latest.batch ||
          !sameTarget(history.tasks.get(id)!, target)
        )
          continue
      } else if (
        !isException(latest) ||
        !(job.reuseRules === false ? sameExecutionTarget : sameTarget)(
          task,
          target,
        )
      )
        continue
      const report = row.run && reports[row.run.id]
      if (!report) {
        if (jobPending(job) && (job.state !== 'stopped' || row.run))
          history.pending = job.id
        continue
      }
      if (
        !matchesRun(report, job, row) ||
        byReport.has(report.id) ||
        report.started < latest.started
      )
        continue
      byReport.set(report.id, history)
      history.tasks.set(report.id, target)
      history.attempts.push(report)
      // 中断的复测不解除原异常，仍可重新发起。
      if (report.status !== 'cancelled') history.latest = report
    }
  }
  const index = {
    byReport,
    originals,
    shared: new Map<string, Map<string, CaseHistory>>(),
  }
  addArchiveHistory(index, jobs, reports)
  return index
}

export type RetestIndex = ReturnType<typeof indexRetests>

export function acceptanceResult(job: Job, index: RetestIndex) {
  return acceptanceOverview(job, index).result
}

export function acceptanceOverview(
  job: Job,
  index: RetestIndex,
  t = originalText,
) {
  const rows = job.sharedPlan ? job.rows : runnable(job)
  const effective = rows.map((row) => {
    const history = row.run
      ? index.byReport.get(row.run.id)
      : index.shared.get(job.id)?.get(row.path)
    if (history?.job.id === job.id && history.original.path === row.path)
      return history.latest
    // 已有进度但报告缺失，不能据此判定通过。
    return { status: row.status ? ('unknown' as const) : undefined }
  })
  const result = summarizeOutcomes(
    effective,
    effective.some((item) => !item.status),
    t,
  )
  const skipped = job.sharedPlan?.skipped ?? job.rows.length - rows.length
  const issue = (['error', 'blocked', 'unknown'] as const).find((status) =>
    effective.some((item) => item.status === status),
  )
  const label =
    result.tone === 'success'
      ? t('status.passed')
      : result.tone === 'danger'
        ? t('status.notPassed')
        : issue
          ? t(`status.${issue}`)
          : t('status.incomplete')
  return {
    passed: effective.filter((item) => item.status === 'passed').length,
    total: effective.length + skipped,
    result: {
      label,
      tone: result.tone,
      summary:
        result.summary +
        (skipped ? ' · ' + t('status.skipped') + ' ' + skipped : ''),
    },
  }
}

export function retestPlan(index: RetestIndex, ids: string[]) {
  const selected = new Map<string, JobRow>()
  let source: Job | undefined
  for (const id of new Set(ids)) {
    const history = index.byReport.get(id)
    if (
      !history ||
      !canRetest(history.latest, history) ||
      history.latest.id !== id
    )
      throw new MessageError('error.retestChanged')
    if (source && source.id !== history.job.id)
      throw new MessageError('error.retestBatch')
    const { original, task } = history
    source = history.job
    selected.set(original.path, {
      path: original.path,
      title: original.title,
      task,
      retest: { batch: original.batch, original: original.id, previous: id },
    })
  }
  if (!source) throw new MessageError('error.retestStatus')
  const rows = source.rows.flatMap((row) => selected.get(row.path) ?? [])
  return { source, rows }
}
