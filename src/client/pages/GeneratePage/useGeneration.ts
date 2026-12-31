import { msg, errorNotice, MessageError } from '@/shared/messages'
import { useEffect, useSyncExternalStore } from 'react'
import { generationPrompt, needsJira, ticket } from '@/client/dsh/generation'
import { generationSession } from '@/client/dsh/generationSession'
import { targetFolder } from '@/client/utils/caseTarget'
import type { CaseStore, CaseTarget } from '@/types/cases'
import type { CheckSession, SessionMessage } from '@/types/execution'

export function useGeneration(session: CheckSession, store: CaseStore) {
  const drafts = generationSession(session)
  const { progress, error, pending, proposal } = useSyncExternalStore(
    drafts.subscribe,
    drafts.snapshot,
  )
  async function generate(
    value: string,
    material: SessionMessage,
    readIssue: boolean,
    target: CaseTarget,
    platforms: string[],
  ) {
    if (drafts.snapshot().progress || proposal) return
    drafts.advance('prepare', msg('draft.checking'))
    try {
      const issue =
        !value.trim() && target.stage === 'regression'
          ? { key: '', url: '' }
          : ticket(value)
      if (!issue) throw new MessageError('error.jiraUrl')
      const folder = targetFolder(target, issue.key)
      const { items: existing, errors } = await store.load(folder)
      if (errors.length) throw new MessageError('error.folderCases')
      const id = crypto.randomUUID()
      const prompt = generationPrompt(
        id,
        issue,
        material,
        existing,
        readIssue,
        folder,
        platforms,
      )
      if (needsJira(issue, material, readIssue)) {
        drafts.advance('prepare', msg('draft.browser'))
        await session.dependencies.requireReady()
      }
      drafts.advance(
        'submit',
        material.files.length ? msg('draft.upload') : msg('draft.submit'),
      )
      const requestId = await session.send({
        text: prompt,
        files: material.files,
      })
      drafts.advance('submit', msg('draft.submitted'), {
        id,
        requestId,
        key: issue.key,
        folder,
        existing,
        platforms,
      })
    } catch (e) {
      drafts.update({
        error: errorNotice(e, 'error.generate'),
      })
    }
  }

  useEffect(() => drafts.watch(store), [drafts, store, pending])
  return {
    generate,
    progress,
    error,
    proposal,
    patch: drafts.patch,
    reset: drafts.close,
    stop: pending ? drafts.close : undefined,
  }
}
