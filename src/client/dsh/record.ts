import { verifySteps } from '@/client/utils/evidence'
import type { CheckSession, ProbeResult } from '@/types/execution'
import type { Recording, Report } from '@/types/reports'

export async function recordResult(
  session: CheckSession,
  run: Recording,
  answer: ProbeResult,
) {
  const { id, started, task } = run
  const checked = await verifySteps(
    task.count,
    (step) => session.screenshot(id, step),
    () => false,
  )
  let saved: Report | undefined
  const warnings: string[] = []
  if (checked.missing.length)
    warnings.push('未取得可读截图的步骤：' + checked.missing.join('、'))
  const status =
    answer.status === 'passed' && checked.missing.length
      ? 'unknown'
      : answer.status
  if (task?.actions && task.expected && status !== 'running') {
    try {
      const report = {
        id,
        batch: run.batch ?? id,
        total: run.total ?? 1,
        started,
        path: task.path,
        title: task.title || task.path,
        environment: task.environment.name,
        platform: task.platform,
        status,
        text: answer.text,
        actions: task.actions,
        expected: task.expected,
        available: checked.available,
      }
      await session.reports.save(report)
      saved = report
    } catch (error) {
      warnings.push(
        '报告保存失败：' +
          (error instanceof Error ? error.message : '请重试。'),
      )
    }
  }
  return {
    saved,
    available: checked.available,
    status,
    warning: warnings.join('\n'),
  }
}
