import { MessageError } from '@/shared/messages'
import type { DraftPayload } from '@/types/generation'

export const draftToolName = 'caserelay_submit_drafts'

export function draftPayload(input: unknown, id: string): DraftPayload {
  const data = input as Partial<DraftPayload> | null
  if (!data || data.runId !== id)
    throw new MessageError('error.wrongGeneration')
  if (
    !Array.isArray(data.cases) ||
    !data.cases.every(
      (row) => row && typeof row === 'object' && !Array.isArray(row),
    )
  )
    throw new MessageError('error.draftsList')
  if (
    !Array.isArray(data.questions) ||
    !data.questions.every(
      (q) => typeof q === 'string' && q.trim() && !/[\r\n\0]/.test(q),
    )
  )
    throw new MessageError('error.questions')
  return { runId: id, cases: data.cases, questions: data.questions }
}
