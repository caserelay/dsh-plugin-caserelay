import { msg, errorNotice, type SystemMessage } from '@/shared/messages'
import { stepPlan, verifySteps } from '@/client/utils/evidence'
import type { CheckSession, ProbeResult } from '@/types/execution'
import type { Recording, Report } from '@/types/reports'

export async function recordResult(
  session: CheckSession,
  run: Recording,
  answer: ProbeResult,
) {
  const { id, started, task } = run
  const { preconditionBlocked, cleanupIssue } = answer
  const { reached } = stepPlan(answer.text, task.count, preconditionBlocked)
  // 前置检查受阻时 1.png 只用来记录现场，不计入步骤截图。
  const checked = await verifySteps(
    preconditionBlocked ? 1 : reached,
    (step) => session.screenshot(id, step),
    () => false,
  )
  let saved: Report | undefined
  let warning: SystemMessage | undefined
  if (!preconditionBlocked && checked.missing.length)
    warning = msg('error.missingScreens', { value: checked.missing.join(', ') })
  const status =
    answer.status === 'passed' && checked.missing.length
      ? 'unknown'
      : answer.status
  if (task?.actions && task.expected && status !== 'running') {
    try {
      const report = {
        id,
        batch: run.batch ?? id,
        ...(run.retest && { retest: run.retest }),
        total: run.total ?? 1,
        started,
        path: task.path,
        title: task.title || task.path,
        environment: task.environment.name,
        platform: task.platform,
        status,
        text: answer.text,
        ...(preconditionBlocked && { preconditionBlocked }),
        ...(cleanupIssue && { cleanupIssue }),
        actions: task.actions,
        expected: task.expected,
        available: checked.available,
      }
      await session.reports.save(report)
      saved = report
    } catch (error) {
      const failure = msg('error.saveReport', {
        value: errorNotice(error, 'error.retry'),
      })
      warning = warning
        ? msg('notice.lines', { first: warning, second: failure })
        : failure
    }
  }
  return {
    saved,
    available: checked.available,
    status,
    warning: warning ?? ('' as const),
  }
}
