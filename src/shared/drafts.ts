import type { DraftPayload } from '@/types/generation'

export const draftToolName = 'caserelay_submit_drafts'

export function draftPayload(input: unknown, id: string): DraftPayload {
  const data = input as Partial<DraftPayload> | null
  if (!data || data.runId !== id) throw new Error('草稿与本次生成任务不匹配。')
  if (
    !Array.isArray(data.cases) ||
    !data.cases.every(
      (row) => row && typeof row === 'object' && !Array.isArray(row),
    )
  )
    throw new Error('请提供草稿列表，无法读取需求时请提交空列表。')
  if (
    !Array.isArray(data.questions) ||
    !data.questions.every(
      (q) => typeof q === 'string' && q.trim() && !/[\r\n\0]/.test(q),
    )
  )
    throw new Error('请将待确认事项逐条填写到 questions 中。')
  return { runId: id, cases: data.cases, questions: data.questions }
}
