import type { StepResult } from '@/types/execution'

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
