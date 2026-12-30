import {
  awaitingStop,
  canRerun,
  currentRow,
  jobPending,
  jobPrompt,
  jobTask,
  parseJob,
  rerunRow,
  runnable,
} from '@/shared/jobs'
import { DependencyError } from '@/client/dsh/dependencies'
import { isArchiveBatch } from '@/shared/reports'
import { sameRule } from '@/shared/rules'
import type { RuleMap } from '@/types/cases'
import {
  indexRetests,
  matchesRun,
  retestPlan,
  sameTarget,
} from '@/shared/retests'
import { observeToolResults } from '@/client/dsh/toolTurn'
import { readRun, receiptResult } from '@/client/dsh/probe'
import { recordResult } from '@/client/dsh/record'
import { acceptancePrompt } from '@/client/dsh/acceptance'
import type { CheckSession } from '@/types/execution'
import type { Job, JobRow, QueueSnapshot } from '@/types/jobs'
import type { Report } from '@/types/reports'

export { sameTarget }

export function planJob(
  title: string,
  kind: Job['kind'],
  rows: JobRow[],
  extraPrompt?: string,
): Job {
  const seen = new Set<string>()
  const plan: JobRow[] = []
  // 同一路径只保存一份规则，恢复时无需再次读取工作区。
  const rules: NonNullable<Job['rules']> = {}
  for (const { path, title, task, reason, retest } of rows) {
    if (seen.has(path)) continue
    seen.add(path)
    for (const [key, rule] of Object.entries(task?.rules ?? {})) {
      if (rules[key] && !sameRule(rules[key], rule))
        throw new Error('同一业务规则存在不同版本，请刷新项目。')
      rules[key] = rule
    }
    // Keep only the origin, never copy query strings or workspace configuration.
    plan.push({
      path,
      title,
      reason,
      ...(retest && { retest }),
      task: task && {
        ...task,
        rules: undefined,
        ruleKeys: Object.keys(task.rules ?? {}),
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
  runningJob() {
    const { jobs, scheduled } = this.state
    if (scheduled.length) return jobs.find((job) => job.id === scheduled[0])
    // 返回面板时只认当前会话仍在运行的请求。待恢复的计划不点亮红点，也不会自动派发。
    return jobs.find((job) => {
      if (job.state !== 'running') return false
      const run = currentRow(job)?.run
      if (!run || run.sessionId !== this.session.sessionId) return false
      const { entries } = this.session.events.getSnapshot()
      return (
        readRun(entries, run.id, undefined, run.requestId)?.status === 'running'
      )
    })
  }
  hasRunningTask = () => !!this.runningJob()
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
  private enqueue<T>(
    action: () => Promise<T>,
    onError?: (error: unknown) => void,
  ) {
    const next = this.serial.then(action)
    this.serial = next.then(
      () => {},
      onError ??
        ((e) => {
          if (e instanceof DependencyError) this.update({ error: message(e) })
          else this.update({ error: message(e), loading: false, scheduled: [] })
        }),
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
      if (this.state.jobs.some((j) => currentRow(j)?.run)) this.tick(true)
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
      const { jobs, errors } = await this.session.jobs.load()
      const history = await this.session.reports.load(jobs)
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
          !j.rows[0].retest &&
          jobPending(j) &&
          jobPrompt(j) === jobPrompt(job) &&
          runnable(j).length === targets.length &&
          runnable(j).every((r, i) =>
            sameTarget(jobTask(j, r.task!), jobTask(job, targets[i].task!)),
          ),
      )
      if (duplicate) return duplicate.id
      return this.schedule(job)
    })

  retest = (
    ids: string[],
    extraPrompt?: string,
    current?: Map<string, RuleMap | undefined>,
  ) =>
    this.enqueue(
      async () => {
        if (!this.connected || this.state.loading)
          throw new Error('请等待任务加载完成。')
        const { jobs, reports } = this.state
        const { source, rows } = retestPlan(indexRetests(jobs, reports), ids)
        if (isArchiveBatch(source.id)) {
          // 同事的工作区版本号不能复用，重新读取本机用例、平台和环境再核对。
          const folders = new Map<
            string,
            Awaited<ReturnType<CheckSession['sharedTargets']>>
          >()
          for (const row of rows) {
            const folder = row.path.slice(0, row.path.lastIndexOf('/'))
            const resolve =
              folders.get(folder) ?? (await this.session.sharedTargets(folder))
            folders.set(folder, resolve)
            const task = resolve(row.task!)
            if (
              !task ||
              JSON.stringify(task.actions) !==
                JSON.stringify(row.task!.actions) ||
              JSON.stringify(task.expected) !==
                JSON.stringify(row.task!.expected)
            )
              throw new Error(
                '共享报告与本机用例或环境不一致，请重新发起验收。',
              )
            row.task = { ...task, rules: row.task!.rules }
          }
        }
        if (current)
          for (const row of rows) {
            if (!current.has(row.path))
              throw new Error('请刷新后检查用例规则。')
            row.task = { ...row.task!, rules: current.get(row.path) }
          }
        // 整批先核对一次，派发每条用例时仍要核对，避免复测到不同版本。
        for (const row of rows) await this.session.verifyTarget(row.task!)
        if (!this.connected) throw new Error('面板已关闭，未创建复测任务。')
        return this.schedule({
          ...planJob('复测 · ' + source.title, 'batch', rows, extraPrompt),
          reuseRules: !current,
        })
      },
      () => {
        // 表单显示复测校验错误，保留其他任务的派发队列。
      },
    )

  rerun = (batch: string, id: string) =>
    this.enqueue(
      async () => {
        if (!this.connected || this.state.loading)
          throw new Error('请等待任务加载完成。')
        const { jobs, reports } = this.state
        const source = jobs.find((job) => job.id === batch)
        const history = indexRetests(jobs, reports).byReport.get(id)
        if (
          !source ||
          !history ||
          history.latest.batch !== batch ||
          history.latest.id !== id ||
          !canRerun(history.latest.status) ||
          history.pending
        )
          throw new Error('该用例已有新结果或正在重新执行，请刷新任务。')

        const row = rerunRow(source, id)
        await this.session.verifyTarget(row.task)
        if (!this.connected) throw new Error('面板已关闭，未创建单条任务。')
        return this.schedule({
          ...planJob(
            '重新执行 · ' + row.title,
            'single',
            [row],
            jobPrompt(source),
          ),
          rerunOf: source.id,
        })
      },
      () => {
        // 由当前用例显示校验错误，不影响其他排队任务。
      },
    )

  private async schedule(job: Job) {
    await this.session.dependencies.requireReady()
    if (!this.connected) throw new Error('面板已关闭，未创建任务。')
    await this.session.jobs.save(job)
    this.update({
      jobs: [job, ...this.state.jobs],
      scheduled: [...this.state.scheduled, job.id],
      error: '',
    })
    this.tick()
    return job.id
  }

  remove = (target: Job | Job[]) =>
    this.enqueue(
      async () => {
        const targets = Array.isArray(target) ? target : [target]
        if (!this.connected || this.state.loading || !targets.length)
          throw new Error('任务已变化，请刷新后重试。')
        const current = new Map(this.state.jobs.map((job) => [job.id, job]))
        for (const { id, revision } of targets) {
          const job = current.get(id)
          if (!job || job.revision !== revision)
            throw new Error('任务已变化，请刷新后重试。')
          if (jobPending(job)) throw new Error('请先完成或终止任务。')
          current.delete(id)
        }
        try {
          await this.session.jobs.remove(target)
        } catch (e) {
          // 文件系统可能只完成了部分删除，按磁盘实际状态刷新列表。
          if (targets.length > 1 && this.connected) void this.reload()
          throw e
        }
        const jobs = [...current.values()]
        // 删除本地计划后，重新从 Markdown 绑定原批次和复测，避免继续使用已删除的任务编号。
        try {
          const history = await this.session.reports.load(jobs)
          this.update({
            jobs,
            reports: Object.fromEntries(history.reports.map((r) => [r.id, r])),
            error: history.errors.join('、'),
          })
        } catch (e) {
          this.update({ jobs, error: '任务已删除，请刷新报告。' + message(e) })
        }
      },
      () => {
        // 在确认框中显示删除错误，其他任务继续派发。
      },
    )

  control = (id: string, action: 'pause' | 'resume' | 'stop') =>
    this.enqueue(async () => {
      const job = this.state.jobs.find((j) => j.id === id)
      if (!job || !jobPending(job) || (awaitingStop(job) && action !== 'stop'))
        return
      const run = currentRow(job)?.run
      if (action === 'resume') {
        if (this.state.scheduled.includes(id)) return
        await this.save(job, { state: 'running', note: '' })
        this.update({ scheduled: [...this.state.scheduled, id], error: '' })
      } else if (action === 'pause') {
        await this.save(job, { state: 'paused', note: '' })
      } else {
        // 先持久化停止派发，即使 DSH 暂时无法取消也不能执行下一条。
        const stopped = await this.save(job, {
          state: 'stopped',
          note: run ? '已停止后续派发，正在终止当前用例。' : '',
        })
        if (run) {
          const result = await this.session
            .cancelRun(run)
            .catch(() => 'unconfirmed')
          if (result === 'removed') {
            // 已撤回的排队消息不会产生 turn/end，也没有执行报告。
            await this.save(stopped, {
              rows: stopped.rows.map((row) =>
                row.run?.id === run.id ? { ...row, run: undefined } : row,
              ),
              note: '已从 DSH 队列撤回该用例，未开始执行。',
            })
          } else {
            await this.save(stopped, {
              note:
                result === 'requested'
                  ? '已请求中断当前用例，等待 DSH 确认。'
                  : '已停止后续派发，尚未确认当前用例是否结束。请切回原会话后重试终止。',
            })
          }
        }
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
      await this.session.dependencies.requireReady(true)
      if (!this.connected) return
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
      const { jobs, reports } = this.state
      const history = indexRetests(jobs, reports).byReport.get(id)
      if (history && (history.pending || history.latest.id !== id)) return
      await this.reconcile(job, row, true, true)
    })

  private async reconcile(job: Job, row: JobRow, disk: boolean, retry = false) {
    const { run, task } = row
    if (!run || !task) return
    let report: Report | undefined = this.state.reports[run.id]
    if (report && !matchesRun(report, job, row))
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
        answer?.status === 'unknown' ||
        answer?.status === 'error'
      ) {
        const receipt = await this.session.jobs.receipt(run.id)
        if (receipt) {
          const saved = receiptResult(receipt, run.id, task.count)
          if (answer?.status !== 'error' || saved.status !== 'unknown')
            answer = saved
        }
      }
      if (!answer || answer.status === 'running') return
      if (retry && answer.status === 'unknown') return
      const total = runnable(job).length
      const result = await recordResult(
        this.session,
        {
          ...run,
          task: jobTask(job, task),
          batch: job.id,
          total,
          retest: row.retest,
        },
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
      ['cancelled', 'unknown', 'blocked', 'error'].includes(status)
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
            : status === 'error'
              ? '上条用例执行异常。点击「继续」将从下一条用例开始。'
              : '请核对上条结果，确认后可继续剩余用例。'
          : '',
    })
  }
}
