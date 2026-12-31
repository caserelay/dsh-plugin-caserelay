import { originalText } from '@/shared/messages'
import { readStepResults } from '@/shared/step-results'
export { readStepResults } from '@/shared/step-results'
import type { Report } from '@/types/reports'

// 新报告带有中文原因，旧报告可能只有 DSH 的原始错误。
export function describeExecutionError(text: string, t = originalText) {
  const source = text.trim()
  for (const key of [
    'error.transport',
    'error.timeout',
    'error.turn',
  ] as const) {
    const label = originalText(key)
    if (source === label) return { title: t(key), detail: '' }
    if (source.startsWith(label + '（') && source.endsWith('）。')) {
      const detail = source.slice(label.length + 1, -2)
      return {
        title: t(key),
        detail:
          detail === originalText('error.unknown')
            ? t('error.unknown')
            : detail,
      }
    }
  }
  return {
    title: t(
      source === 'DeepSeek Messages transport failed'
        ? 'error.transport'
        : 'status.error',
    ),
    detail: source,
  }
}

// 只有明确的中止位置才能判定后续未执行。缺少截图或回执本身并不代表未执行。
export function stepPlan(
  text: string,
  count: number,
  preconditionBlocked?: string,
) {
  const { results, note } = readStepResults(
    preconditionBlocked ? '' : text,
    count,
  )
  let reached = preconditionBlocked ? 0 : count
  if (results.size && results.size < count) {
    let last = 0
    for (const step of results.keys()) last = Math.max(last, step)
    const status = results.get(last)?.status
    if (status === 'BLOCKED' || status === 'FAIL') reached = last
  }
  return { results, note, reached }
}

export function evidenceSummary(report: Report, t = originalText) {
  const { text, actions, available, preconditionBlocked } = report
  const { reached } = stepPlan(text, actions.length, preconditionBlocked)
  const saved = new Set(available)
  const missing = Array.from({ length: reached }, (_, i) => i + 1).filter(
    (n) => !saved.has(n),
  )
  const remaining = actions.length - reached
  const summary = preconditionBlocked
    ? available.length
      ? t('evidence.blocked')
      : t('evidence.noImage')
    : t('evidence.total', { saved: reached - missing.length, total: reached })
  return {
    missing,
    summary: remaining
      ? summary + ' · ' + t('evidence.skipped', { count: remaining })
      : summary,
  }
}

export async function verifySteps(
  count: number,
  read: (step: number) => Promise<Blob>,
  stopped: () => boolean,
) {
  const available: number[] = []
  const missing: number[] = []
  for (let step = 1; step <= count && !stopped(); step++) {
    let url = ''
    try {
      const file = await read(step)
      url = URL.createObjectURL(file)
      const image = new Image()
      image.src = url
      await image.decode()
      available.push(step)
    } catch {
      missing.push(step)
    } finally {
      if (url) URL.revokeObjectURL(url)
    }
  }
  return { available, missing }
}
