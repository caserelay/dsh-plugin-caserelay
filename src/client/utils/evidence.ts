import type { StepResult } from '@/types/execution'
import type { Report } from '@/types/reports'

// 回执按「序号. 状态 实际结果」逐行记录，其他任务提示单独显示。
export function readStepResults(text: string, count: number) {
  const results = new Map<number, StepResult>()
  const notes: string[] = []
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^(\d+)\. (PASS|FAIL|BLOCKED) (.+)$/)
    const step = Number(match?.[1])
    if (!match || step < 1 || step > count || results.has(step)) {
      notes.push(line)
      continue
    }
    results.set(step, {
      status: match[2] as StepResult['status'],
      actual: match[3],
    })
  }
  return { results, note: notes.join('\n').trim() }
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

export function evidenceSummary(report: Report) {
  const { text, actions, available, preconditionBlocked } = report
  const { reached } = stepPlan(text, actions.length, preconditionBlocked)
  const saved = new Set(available)
  const missing = Array.from({ length: reached }, (_, i) => i + 1).filter(
    (n) => !saved.has(n),
  )
  const remaining = actions.length - reached
  const summary = preconditionBlocked
    ? available.length
      ? '已保存阻塞现场'
      : '无现场截图'
    : '步骤截图 ' + (reached - missing.length) + ' / ' + reached
  return {
    missing,
    summary: remaining ? summary + ' · 未执行 ' + remaining + ' 步' : summary,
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
