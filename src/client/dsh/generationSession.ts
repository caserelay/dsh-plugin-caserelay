import { errorNotice, type Notice, msg, MessageError } from '@/shared/messages'
import { lastGeneration, parseProposal } from '@/client/dsh/generation'
import { observeToolResults, readToolTurn } from '@/client/dsh/toolTurn'
import { draftToolName } from '@/shared/drafts'
import type { EventSource } from '@/types/dsh/events'
import type { CaseStore } from '@/types/cases'
import type { CheckSession } from '@/types/execution'
import type {
  DraftProgress,
  GenerationRequest,
  ReviewRow,
  TicketProposal,
} from '@/types/generation'

interface GenerationState {
  progress?: DraftProgress
  error?: Notice
  pending?: GenerationRequest
  proposal?: TicketProposal
}

type Source = Pick<CheckSession, 'sessionId' | 'events'>
type Load = Pick<CaseStore, 'load'>

export async function loadSavedCases(
  store: Load,
  folder: string,
  receipts: string[],
) {
  const { items, errors } = await store.load(folder)
  const byPath = new Map(items.map((item) => [item.path, item]))
  return receipts.map((file) => {
    const path = folder + '/' + file
    const item = byPath.get(path)
    if (!item) {
      const failure = errors.find((e) =>
        typeof e === 'string'
          ? e.startsWith(path + ' ')
          : e.params?.path === path,
      )
      if (failure)
        throw typeof failure === 'string'
          ? new Error(failure)
          : new MessageError(failure)
      throw new MessageError('error.draftMissing', { value: path })
    }
    return item
  })
}

// 切到聊天时 DSH 会卸载面板。请求、审核中的编辑与保存进度跟随会话绑定。
const sessions = new WeakMap<EventSource, GenerationSession>()

export function generationSession({ sessionId, events }: Source) {
  let session = sessions.get(events)
  if (!session) {
    session = new GenerationSession(sessionId, events)
    sessions.set(events, session)
  }
  return session
}

class GenerationSession {
  private readonly storageKey: string
  private readonly listeners = new Set<() => void>()
  private state: GenerationState = {}
  private dismissed?: string

  constructor(
    sessionId: string,
    private readonly events: EventSource,
  ) {
    this.storageKey = 'caserelay:drafts:closed:' + sessionId
    try {
      this.dismissed = localStorage.getItem(this.storageKey) ?? undefined
    } catch {
      // 存储不可用时仍可在当前会话绑定内恢复。
    }
  }

  snapshot = () => this.state
  subscribe = (notify: () => void) => {
    this.listeners.add(notify)
    return () => this.listeners.delete(notify)
  }
  update = (state: GenerationState) => {
    this.state = state
    this.listeners.forEach((notify) => notify())
  }
  advance(
    phase: DraftProgress['phase'],
    message: Notice,
    pending?: GenerationRequest,
  ) {
    const startedAt =
      this.state.progress?.startedAt ??
      (pending ? pending.startedAt : Date.now())
    this.update({ progress: { phase, message, startedAt }, pending })
  }

  private dismiss(id: string) {
    this.dismissed = id
    try {
      // 仅记录已处理的请求编号，不缓存需求、附件或草稿正文。
      localStorage.setItem(this.storageKey, id)
    } catch {
      // 内存标记仍有效。
    }
  }
  close = () => {
    const { pending, proposal } = this.state
    if (proposal) this.dismiss(proposal.id)
    if (pending) this.dismiss(pending.id)
    this.update(pending ? { error: msg('draft.stopped') } : {})
  }

  patch = (index: number, values: Partial<ReviewRow>) => {
    const { proposal } = this.state
    if (!proposal) return
    const drafts = proposal.drafts.map((row, i) =>
      i === index ? { ...row, ...values } : row,
    )
    if (drafts.every((row) => row.receipt)) this.dismiss(proposal.id)
    this.update({ proposal: { ...proposal, drafts } })
  }

  watch(store: Load) {
    // 保存后当前审核页仍可制定执行计划，重新打开面板时不再显示已处理的草稿。
    if (this.state.proposal && this.state.proposal.id === this.dismissed)
      this.update({})
    return observeToolResults(this.events, (entries) => {
      const { pending, progress, proposal, error } = this.state
      if (!pending && (progress || proposal || error)) return true
      const request = pending ?? lastGeneration(entries, this.dismissed)
      if (!request) return
      const { id, requestId } = request
      const turn = readToolTurn(
        entries,
        id,
        draftToolName,
        'caserelayDrafts',
        requestId,
      )
      if (!turn) return
      if (turn.status === 'running') {
        if (progress?.phase !== 'generate')
          this.advance('generate', msg('draft.generating'), request)
        return
      }
      if (turn.status === 'submitted') {
        this.advance('review', msg('draft.validating'))
        void this.review(request, turn.payload, store)
      } else if (pending) {
        this.dismiss(id)
        this.update({ error: turn.notice })
      }
      return true
    })
  }

  private async review(
    request: GenerationRequest,
    payload: unknown,
    store: Load,
  ) {
    const { id, key, folder, platforms, unchanged } = request
    try {
      let existing = request.existing
      if (!existing) {
        const { items, errors } = await store.load(folder)
        if (errors.length) throw new MessageError('error.folderCases')
        existing = items
      }
      const result = parseProposal(payload, id, existing, platforms, unchanged)
      this.update({
        proposal: {
          id,
          key,
          folder,
          questions: result.questions,
          drafts: result.drafts.map((draft) => ({
            ...draft,
            selected: !draft.original,
            receipt: '',
          })),
        },
      })
    } catch (e) {
      this.update({ error: errorNotice(e, 'error.readDraft') })
    }
  }
}
