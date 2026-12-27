import type { Receipt } from '@/types/execution'

export const resultToolName = 'caserelay_submit_result'
export const placeholder = 'What needs to be done?'

export function parseReceipt(input: unknown, count?: number): Receipt {
  const value = input as Partial<Receipt> | null
  if (
    !value ||
    typeof value.runId !== 'string' ||
    !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value.runId)
  )
    throw new Error('请提供当前任务的完整 runId。')
  const list = value.steps
  const limit = count ?? 1
  if (!Array.isArray(list) || !list.length || list.length > limit)
    throw new Error('请按执行顺序提交 1 至 ' + limit + ' 条记录。')
  const steps = list.map((step, index) => {
    if (
      !step ||
      !['PASS', 'FAIL', 'BLOCKED'].includes(step.status) ||
      typeof step.actual !== 'string' ||
      !step.actual.trim()
    )
      throw new Error('第 ' + (index + 1) + ' 步缺少有效状态或实际观察。')
    return { status: step.status, actual: step.actual.trim() }
  })
  if (steps.every((s) => s.status === 'PASS')) {
    if (steps.length !== limit)
      throw new Error('全部通过时必须提交全部 ' + limit + ' 步。')
    if (count === undefined && steps[0].actual !== placeholder)
      throw new Error('连接检查请提交输入框实际占位文字，不一致时应标记 FAIL。')
  }
  return { runId: value.runId, steps }
}

export function resultInstruction(id: string) {
  return (
    '结束前调用 ' +
    resultToolName +
    ' 一次，runId 为 ' +
    id +
    '，steps 按执行顺序提交每一步的 status（PASS、FAIL 或 BLOCKED）和 actual（脱敏的实际观察或具体原因）。未能开始时在第一步报告 BLOCKED。工具报错时修正后重试。聊天回复可自由表达，无需重复工具参数。'
  )
}
