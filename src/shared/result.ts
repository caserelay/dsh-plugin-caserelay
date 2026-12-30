import type { Receipt } from '@/types/execution'

export const resultToolName = 'caserelay_submit_result'
export const placeholder = 'What needs to be done?'
export const actualInstruction =
  '验收时用一句话说明关键观察或失败、阻塞的具体原因。省略截图保存说明、文件名、路径和大小。'

export function parseReceipt(input: unknown, count?: number): Receipt {
  const value = input as Partial<Receipt> | null
  if (
    !value ||
    typeof value.runId !== 'string' ||
    !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value.runId)
  )
    throw new Error('请提供当前任务的完整 runId。')
  const { preconditionBlocked, cleanupIssue, steps: list } = value
  for (const reason of [preconditionBlocked, cleanupIssue]) {
    if (
      reason !== undefined &&
      (count === undefined || typeof reason !== 'string' || !reason.trim())
    )
      throw new Error('前置条件阻塞或清理异常仅用于用例验收，须提供具体原因。')
  }
  if (preconditionBlocked && (!Array.isArray(list) || list.length))
    throw new Error('前置条件阻塞时 steps 必须为空数组，不要填充未执行的步骤。')
  const limit = count ?? 1
  if (
    !Array.isArray(list) ||
    (!list.length && !preconditionBlocked) ||
    list.length > limit
  )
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
  if (steps.some((s, i) => s.status === 'BLOCKED' && i < steps.length - 1))
    throw new Error('请只提交到首个阻塞步骤，后续未执行步骤由插件标记。')
  if (steps.length && steps.every((s) => s.status === 'PASS')) {
    if (steps.length !== limit)
      throw new Error('全部通过时必须提交全部 ' + limit + ' 步。')
    if (count === undefined && steps[0].actual !== placeholder)
      throw new Error(
        '浏览器实测请提交输入框实际占位文字，不一致时应标记 FAIL。',
      )
  }
  return {
    runId: value.runId,
    steps,
    ...(preconditionBlocked && {
      preconditionBlocked: preconditionBlocked.trim(),
    }),
    ...(cleanupIssue && { cleanupIssue: cleanupIssue.trim() }),
  }
}

export function resultInstruction(id: string, acceptance = false) {
  const rules = acceptance
    ? '步骤开始前受阻时，steps 传 []，用 preconditionBlocked 填写原因。执行中受阻时，只提交到受阻的那一步并标记 BLOCKED。未执行的步骤不要提交。清理未完成时另填 cleanupIssue 说明残留和原因，保留各步实际结果。无异常时省略相应字段。'
    : '未能开始时在第一步报告 BLOCKED。'
  return `结束前调用 ${resultToolName} 一次，runId 为 ${id}，steps 按执行顺序提交每一步的 status（PASS、FAIL 或 BLOCKED）和 actual（实际结果）。${actualInstruction}${rules}工具报错时修正后重试。聊天回复可自由表达，无需重复工具参数。`
}
