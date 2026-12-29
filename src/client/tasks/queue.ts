import {
  currentRow,
  jobPrompt,
  jobTask,
  parseJob,
  runnable,
} from '@/shared/jobs'
import { ruleFolder, sameRule } from '@/shared/rules'
import { observeToolResults } from '@/client/dsh/toolTurn'
import { readRun, receiptResult } from '@/client/dsh/probe'
import { recordResult } from '@/client/dsh/record'
import { acceptancePrompt } from '@/client/dsh/acceptance'
import type { CheckSession, Acceptance } from '@/types/execution'
import type { Job, JobRow, QueueSnapshot } from '@/types/jobs'
import type { Report } from '@/types/reports'

export function sameTarget(a: Acceptance, b: Acceptance) {
  return (
    a.path === b.path &&
    sameRule(a.rule, b.rule) &&
    a.version === b.version &&
    a.platform === b.platform &&
    a.environment.name === b.environment.name &&
    a.environment.origin === b.environment.origin &&
    a.environment.version === b.environment.version
  )
}

export function planJob(
  title: string,
  kind: Job['kind'],
  rows: JobRow[],
  extraPrompt?: string,
): Job {
  const seen = new Set<string>()
  const plan: JobRow[] = []
  // 同一目录只保存一份规则，恢复时无需再次读取工作区。
  const rules: NonNullable<Job['rules']> = {}
  for (const { path, title, task, reason } of rows) {
    if (seen.has(path)) continue
    seen.add(path)
    if (task?.rule) rules[ruleFolder(path)] = task.rule
    // Keep only the origin, never copy query strings or workspace configuration.
    plan.push({
      path,
      title,
      reason,
      task: task && {
        ...task,
        rule: undefined,
        environment: {
          name: task.environment.name,
          version: task.environment.version,
          origin: task.environment.origin,
          baseURL: task.environment.origin,
        },
      },
    })
  }
  return parseJob({
    id: crypto.randomUUID(),
    created: Date.now(),
    revision: 1,
    kind,
    title,
    extraPrompt: extraPrompt?.trim() || undefined,
    rules: Object.keys(rules).length ? rules : undefined,
    rows: plan,
    state: 'running',
    note: '',
  })
}

function message(e: unknown) {
  return e instanceof Error ? e.message : '任务更新失败。'
}

export class TaskQueue {
  private state: QueueSnapshot = {
    jobs: [],
    reports: {},
    scheduled: [],
    loading: true,
    error: '',
  }
  private listeners = new Set<() => void>()
  private serial = Promise.resolve()
  private connected = false
  private checking = false
  private readDisk = false
  constructor(private session: CheckSession) {}
  snapshot = () => this.state
  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }
  private update(patch: Partial<QueueSnapshot>) {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach((f) => f())
  }
  private enqueue<T>(action: () => Promise<T>) {
    const next = this.serial.then(action)
    this.serial = next.then(
      () => {},
      (e) => {
        this.update({ error: message(e), loading: false, scheduled: [] })
      },
    )
    return next
  }
  connect = () => {
    this.connected = true
    this.reload()
    const off = observeToolResults(this.session.events, () => {
      this.tick()
    })
    const timer = setInterval(() => {
      if (
        this.state.jobs.some((j) => currentRow(j)?.run && j.state !== 'stopped')
      )
        this.tick(true)
    }, 5000)
    return () => {
      this.connected = false
      off()
      clearInterval(timer)
    }
  }
  reload = () =>
    this.enqueue(async () => {
      this.update({ loading: true, error: '' })
      const [{ jobs, errors }, history] = await Promise.all([
        this.session.jobs.load(),
        this.session.reports.load(),
      ])
      const reports = Object.fromEntries(history.reports.map((r) => [r.id, r]))
      const scheduled = this.state.scheduled.filter((id) =>
        jobs.some((j) => j.id === id && j.state === 'running'),
      )
      this.update({
        jobs,
        scheduled,
        reports,
        loading: false,
        error: errors.concat(history.errors).join('、'),
      })
      this.tick(true)
    })

  private async save(job: Job, changes: Partial<Job>) {
    const next = { ...job, ...changes, revision: job.revision + 1 }
    await this.session.jobs.save(next)
    this.update({
      jobs: this.state.jobs.map((item) => (item.id === next.id ? next : item)),
      scheduled: this.state.scheduled.filter(
        (id) => id !== job.id || next.state === 'running',
      ),
    })
    return next
  }
  start = (
    title: string,
    kind: Job['kind'],
    rows: JobRow[],
    extraPrompt?: string,
  ) =>
    this.enqueue(async () => {
      if (!this.connected || this.state.loading)
        throw new Error('请等待任务加载完成。')
      const job = planJob(title, kind, rows, extraPrompt)
      const targets = runnable(job)
      const duplicate = this.state.jobs.find(
        (j) =>
          !['stopped', 'finished'].includes(j.state) &&
          jobPrompt(j) === jobPrompt(job) &&
          runnable(j).length === targets.length &&
          runnable(j).every((r, i) =>
            sameTarget(jobTask(j, r.task!), jobTask(job, targets[i].task!)),
          ),
      )
      if (duplicate) return duplicate.id
      await this.session.jobs.save(job)
      this.update({
        jobs: [job, ...this.state.jobs],
        scheduled: [...this.state.scheduled, job.id],
        error: '',
      })
      this.tick()
      return job.id
    })

  control = (id: string, action: 'pause' | 'resume' | 'stop') =>
    this.enqueue(async () => {
      const job = this.state.jobs.find((j) => j.id === id)
      if (!job || job.state === 'finished' || job.state === 'stopped') return
      const run = currentRow(job)?.run
      if (action === 'resume') {
        if (this.state.scheduled.includes(id)) return
        await this.save(job, { state: 'running', note: '' })
        this.update({ scheduled: [...this.state.scheduled, id], error: '' })
      } else if (action === 'pause') {
        await this.save(job, { state: 'paused', note: '' })
      } else {
        const stopped = await this.save(job, {
          state: 'stopped',
          note: run
            ? '已停止派发。已提交的用例可能仍在执行，请核对原会话。'
            : '',
        })
        if (run && (await this.session.cancelRun(run)))
          await this.save(stopped, {
            note: '已请求中断当前用例，等待会话确认。',
          })
      }
      this.tick(true)
    })

  private tick(disk = false) {
    this.readDisk ||= disk
    if (!this.connected || this.checking) return
    this.checking = true
    void this.enqueue(async () => {
      this.checking = false
      const fromDisk = this.readDisk
      this.readDisk = false
      if (!this.connected || this.state.loading) return
      for (const job of this.state.jobs) {
        const row = currentRow(job)
        if (row?.run) await this.reconcile(job, row, fromDisk)
      }
      const head = this.state.scheduled[0]
      const job = this.state.jobs.find((j) => j.id === head)
      if (!job || !this.connected) return
      const row = currentRow(job)
      if (row?.task && !row.run) await this.dispatch(job, row)
    })
  }

  private async dispatch(job: Job, row: JobRow) {
    const id = crypto.randomUUID()
    const task = {
      ...jobTask(job, row.task!),
      extraPrompt: jobPrompt(job),
      batch: { id: job.id, total: runnable(job).length },
    }
    let checkpoint: Job | undefined
    try {
      await this.session.send(
        acceptancePrompt(id, task),
        task,
        async (requestId) => {
          if (!this.connected) throw new Error('面板已关闭，未发送用例。')
          const run = {
            id,
            started: Date.now(),
            sessionId: this.session.sessionId,
            requestId,
          }
          checkpoint = await this.save(job, {
            rows: job.rows.map((r) => (r === row ? { ...r, run } : r)),
          })
          if (!this.connected) throw new Error('面板已关闭。')
        },
      )
    } catch (e) {
      if (checkpoint) {
        await this.save(checkpoint, {
          state: 'paused',
          note: message(e) + ' 提交状态不明，请核对原会话。不会自动重发。',
        })
      } else {
        await this.save(job, {
          state: 'paused',
          note: row.path + ' · ' + message(e),
        })
      }
    }
    this.tick()
  }

  recheck = (batch: string, id: string) =>
    this.enqueue(async () => {
      const job = this.state.jobs.find((j) => j.id === batch)
      const row = job?.rows.find((r) => r.run?.id === id)
      if (!job || !row || row.status !== 'unknown') return
      await this.reconcile(job, row, true, true)
    })

  private async reconcile(job: Job, row: JobRow, disk: boolean, retry = false) {
    const { run, task } = row
    if (!run || !task) return
    let report: Report | undefined = this.state.reports[run.id]
    if (
      report &&
      (report.batch !== job.id ||
        report.path !== row.path ||
        report.environment !== task.environment.name ||
        report.platform !== task.platform ||
        report.started !== run.started)
    )
      throw new Error('报告与执行计划不匹配。')
    if (!report || retry) {
      let answer =
        run.sessionId === this.session.sessionId
          ? readRun(
              this.session.events.getSnapshot().entries,
              run.id,
              task.count,
              run.requestId,
            )
          : undefined
      if (
        retry ||
        (disk && (!answer || answer.status === 'running')) ||
        answer?.status === 'unknown'
      ) {
        const receipt = await this.session.jobs.receipt(run.id)
        if (receipt) answer = receiptResult(receipt, run.id, task.count)
      }
      if (!answer || answer.status === 'running') return
      if (retry && answer.status === 'unknown') return
      const total = runnable(job).length
      const result = await recordResult(
        this.session,
        { ...run, task, batch: job.id, total },
        answer,
      )
      if (!result.saved)
        throw new Error(result.warning || '报告未保存，请刷新任务。')
      if (
        retry &&
        result.saved.status === 'unknown' &&
        report &&
        report.available.length >= result.saved.available.length
      )
        return
      report = result.saved
      this.update({ reports: { ...this.state.reports, [run.id]: report } })
    }
    const status = report.status
    if (retry) {
      if (status !== row.status)
        await this.save(job, {
          rows: job.rows.map((r) => (r === row ? { ...r, status } : r)),
        })
      return
    }
    const rows = job.rows.map((r) => (r === row ? { ...r, status } : r))
    const remaining = rows.some((r) => r.task && !r.status)
    const pause =
      report.cleanupIssue ||
      ['cancelled', 'unknown', 'blocked'].includes(status)
    const state =
      job.state === 'stopped'
        ? 'stopped'
        : !remaining
          ? 'finished'
          : pause
            ? 'paused'
            : job.state
    await this.save(job, {
      rows,
      state,
      note:
        state === 'paused' && pause
          ? report.cleanupIssue
            ? '上条用例的数据清理未完成，请核对残留数据后再继续。'
            : '请核对上条结果，确认后可继续剩余用例。'
          : '',
    })
  }
}
