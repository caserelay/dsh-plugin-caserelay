import { archiveBatch, hubBatchId, reportId } from './reports'
import { jobPending } from './jobs'
import type { Summary } from './markdown-report'
import type { Job, JobRow } from '@/types/jobs'
import type { Report } from '@/types/reports'
import type { CaseHistory, RetestIndex } from './retests'

// 原任务文件已删除时，保留复测自己的本地编号，改用归档批次定位首轮报告。
export function restoreArchivedBatch(row: JobRow, report: Report) {
  const link = row.retest
  if (
    link &&
    reportId.test(link.batch) &&
    report.originalBatchId?.endsWith('_' + link.batch.slice(0, 8)) &&
    report.id === row.run?.id &&
    report.started === row.run.started &&
    report.path === row.path &&
    report.platform === row.task?.platform &&
    report.environment === row.task.environment.name
  )
    row.retest = {
      ...link,
      batch: archiveBatch(report.environment, report.originalBatchId),
    }
}

// 共同的键来自 Markdown。仅在当前机器存在执行任务时，恢复其本地队列 ID。
export function linkArchive(
  jobs: Job[],
  reports: Report[],
  plans: Map<string, Summary>,
) {
  const local = new Map(
    jobs.map((job) => [
      archiveBatch(
        job.rows.find((row) => row.task)!.task!.environment.name,
        hubBatchId(job.created, job.id),
      ),
      job,
    ]),
  )
  const byJob = new Map([...local].map(([batch, job]) => [job.id, batch]))
  const roots = new Map<string, Report>()
  const key = (r: Report, batch: string) =>
    [r.environment, batch, r.platform, r.path].join('/')
  for (const r of reports) {
    if (!r.batchId) continue
    const plan = plans.get(r.batch)
    if (
      plan &&
      (!plan.platform || plan.platform === r.platform) &&
      (!plan.caseKeys.length || plan.caseKeys.includes(r.path.slice(0, -3)))
    ) {
      r.total = plan.total
      if (plan.caseKeys.length) r.plan = plan
    }
    const job = local.get(r.batch)
    const row = job?.rows.find(
      (item) => item.run?.id === r.id && item.path === r.path,
    )
    if (row?.retest && !byJob.has(row.retest.batch))
      restoreArchivedBatch(row, r)
    if (
      job &&
      row &&
      row.task?.platform === r.platform &&
      row.run?.started === r.started &&
      (row.retest
        ? !!r.originalBatchId &&
          (byJob.get(row.retest.batch) ?? row.retest.batch) ===
            archiveBatch(r.environment, r.originalBatchId)
        : !r.originalBatchId)
    ) {
      r.batch = job.id
      r.retest = row.retest
      // 已完成的旧任务按匹配的原报告显示，保留原批次和复测的独立统计。
      if (row.status === 'failed' && r.status === 'error') row.status = r.status
    }
    if (!r.originalBatchId) roots.set(key(r, r.batchId), r)
  }
  for (const r of reports) {
    if (!r.originalBatchId || r.retest) continue
    const original = roots.get(key(r, r.originalBatchId))
    if (original && original.started <= r.started)
      r.retest = {
        batch: original.batch,
        original: original.id,
        previous: original.id,
      }
  }
}

function snapshot(r: Report) {
  return {
    path: r.path,
    title: r.title,
    platform: r.platform,
    actions: r.actions,
    expected: r.expected,
    count: r.actions.length,
    environment: { name: r.environment, origin: '', baseURL: '' },
    rules: r.snapshots,
  }
}

// 共享报告可在没有本机任务文件时查看。此处重建的只读计划不会进入任务队列。
export function addArchiveHistory(
  index: RetestIndex,
  jobs: Job[],
  reports: Record<string, Report>,
) {
  const { originals, byReport } = index
  const groups = new Map<string, Report[]>()
  for (const r of Object.values(reports)) {
    // 缺少计划时仍可查看明细，不能把已同步的部分用例当成完整批次。
    if (
      !r.batchId ||
      r.originalBatchId ||
      r.retest ||
      originals.has(r.batch) ||
      (!r.plan && (r.needsPlan || r.total > 1))
    )
      continue
    const group = groups.get(r.batch) ?? []
    group.push(r)
    groups.set(r.batch, group)
  }
  for (const [id, list] of groups) {
    const first = list[0],
      plan = first.plan
    const rows = new Map(list.map((r) => [r.path, r]))
    const paths = plan?.caseKeys.map((key) => key + '.md') ?? [...rows.keys()]
    const job: Job = {
      id,
      sharedPlan: plan,
      created: first.started,
      revision: 1,
      state: 'finished',
      kind: first.total > 1 ? 'batch' : 'single',
      title: plan?.title ?? first.title,
      note: '',
      rows: paths.map((path) => {
        const r = rows.get(path)
        return {
          path,
          title: r?.title ?? path,
          task: r ? snapshot(r) : undefined,
          status: r?.status,
        }
      }),
    }
    originals.set(id, job)
    const histories = new Map<string, CaseHistory>()
    index.shared.set(id, histories)
    for (const r of list) {
      const task = snapshot(r)
      const history: CaseHistory = {
        job,
        task,
        original: r,
        latest: r,
        tasks: new Map([[r.id, task]]),
        attempts: [r],
      }
      histories.set(r.path, history)
      byReport.set(r.id, history)
    }
  }
  for (const r of Object.values(reports)) {
    if (!r.retest || byReport.has(r.id)) continue
    const h = byReport.get(r.retest.original)
    if (
      !h ||
      h.job.id !== r.retest.batch ||
      h.original.path !== r.path ||
      h.original.environment !== r.environment ||
      h.original.platform !== r.platform ||
      r.started < h.original.started ||
      (!r.originalBatchId && reportId.test(h.job.id))
    )
      continue
    if (r.originalBatchId && h.original.batchId !== r.originalBatchId) continue
    h.attempts.push(r)
    h.tasks.set(r.id, snapshot(r))
    byReport.set(r.id, h)
  }
  for (const h of new Set(byReport.values())) {
    if (!h.original.batchId) continue
    h.attempts.sort(
      (a, b) =>
        a.started - b.started ||
        Number(!!a.originalBatchId) - Number(!!b.originalBatchId) ||
        (a.batchId ?? '').localeCompare(b.batchId ?? ''),
    )
    h.latest =
      [...h.attempts].reverse().find((r) => r.status !== 'cancelled') ??
      h.original
  }
  for (const job of jobs) {
    if (!jobPending(job)) continue
    for (const row of job.rows) {
      if (
        !row.retest ||
        (row.run && reports[row.run.id]) ||
        (job.state === 'stopped' && !row.run)
      )
        continue
      const history = byReport.get(row.retest.original)
      if (history && history.latest.id === row.retest.previous)
        history.pending = job.id
    }
  }
}
