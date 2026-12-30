import { useEffect, useState } from 'react'
import {
  generationPrompt,
  needsJira,
  parseProposal,
  ticket,
} from '@/client/dsh/generation'
import { observeToolResults, readToolTurn } from '@/client/dsh/toolTurn'
import { draftToolName } from '@/shared/drafts'
import { targetFolder } from '@/client/utils/caseTarget'
import type { CaseStore, CaseTarget } from '@/types/cases'
import type { CheckSession, SessionMessage } from '@/types/execution'
import type { GenerationRequest, TicketProposal } from '@/types/generation'

export function useGeneration(session: CheckSession, store: CaseStore) {
  const [pending, setPending] = useState<GenerationRequest>()
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [proposal, setProposal] = useState<TicketProposal>()
  async function generate(
    value: string,
    material: SessionMessage,
    readIssue: boolean,
    target: CaseTarget,
    platforms: string[],
  ) {
    if (status) return
    setError('')
    setStatus('正在核对已有用例…')
    try {
      const issue =
        !value.trim() && target.stage === 'regression'
          ? { key: '', url: '' }
          : ticket(value)
      if (!issue)
        throw new Error('请填写 Jira 编号或包含 /browse/工单编号 的链接。')
      const folder = targetFolder(target, issue.key)
      const { items: existing, errors } = await store.load(folder)
      if (errors.length)
        throw new Error('目标目录有无法读取的用例，请先检查用例列表。')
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
        setStatus('正在检查浏览器依赖…')
        await session.dependencies.requireReady()
      }
      setStatus(
        material.files.length
          ? '正在上传附件并提交生成请求…'
          : '正在提交生成请求…',
      )
      const requestId = await session.send({
        text: prompt,
        files: material.files,
      })
      setPending({ id, requestId, key: issue.key, folder, existing, platforms })
      setStatus('已提交，等待 Agent 接收…')
    } catch (e) {
      setStatus('')
      setError(e instanceof Error ? e.message : '无法生成用例。')
    }
  }

  useEffect(() => {
    if (!pending) return
    const { events } = session
    const { id, key, folder, existing, platforms } = pending
    return observeToolResults(events, (entries) => {
      const turn = readToolTurn(
        entries,
        id,
        draftToolName,
        'caserelayDrafts',
        pending.requestId,
      )
      if (!turn) return
      if (turn.status === 'running') {
        setStatus('Agent 正在分析测试范围并生成草稿…')
        return
      }
      setStatus('')
      setPending(undefined)
      try {
        if (turn.status !== 'submitted') throw new Error(turn.text)
        setProposal({
          key,
          folder,
          ...parseProposal(turn.payload, id, existing, platforms),
        })
      } catch (e) {
        setError(e instanceof Error ? e.message : '无法读取草稿。')
      }
      return true
    })
  }, [session, pending])
  function stop() {
    setPending(undefined)
    setStatus('')
    setError('已停止接收本次草稿。Agent 可能仍在运行，可在会话中查看。')
  }
  return {
    generate,
    status,
    error,
    proposal,
    reset: () => setProposal(undefined),
    stop: pending ? stop : undefined,
  }
}
