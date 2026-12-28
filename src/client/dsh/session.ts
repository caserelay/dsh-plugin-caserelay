import { jobStore } from '@/client/dsh/jobs'
import { reportStore } from '@/client/dsh/reports'
import { insideWorkspace, workspaceLocation } from '@/client/dsh/project'
import { evidenceDir, evidenceSteps, readScreenshot } from '@/client/dsh/probe'
import type { ClientContext } from '@/types/dsh/client'
import type { CheckSession } from '@/types/execution'

export function createSessionStore(ctx: ClientContext) {
  const list = ctx.sessions.list
  const active = () =>
    Object.values(list.getSnapshot().byId).find(
      (item) => (item.retainedBy.mainView ?? 0) > 0,
    )?.id
  function subscribe(fn: () => void) {
    return list.subscribe(fn)
  }
  function check(sessionId: string): CheckSession | undefined {
    const binding = ctx.sessions.binding(sessionId)
    if (!binding) return
    return {
      sessionId,
      reports: reportStore(ctx, sessionId),
      jobs: jobStore(ctx, sessionId),
      async cancelRun(run) {
        if (
          run.sessionId !== sessionId ||
          active() !== sessionId ||
          ctx.sessions.binding(sessionId) !== binding
        )
          return false
        // DSH cancels the active turn, never a specific queued request.
        const entries = binding.eventSource.getSnapshot().entries
        for (let i = entries.length - 1; i >= 0; i--) {
          const { type, data } = entries[i].event
          if (type === 'turn/start' || type === 'turn/end') return false
          if (type !== 'user/message') continue
          if (
            data.source?.kind !== 'user' ||
            data.source.rpcId !== run.requestId ||
            !data.content?.some(
              (b) =>
                b.type === 'text' &&
                b.text?.startsWith('[CaseRelay ' + run.id + '] [steps:'),
            )
          )
            return false
          return (await binding.session.cancel()).ok
        }
        return false
      },
      events: binding.eventSource,
      screenshot: (id: string, step?: number) =>
        readScreenshot(ctx, sessionId, id, step),
      async steps(id: string, count: number) {
        if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('无效任务编号。')
        const path = evidenceDir(id)
        const root = list.getSnapshot().byId[sessionId]?.cwd
        const response = await ctx.remote.workspaceFiles.list(
          sessionId,
          workspaceLocation(root, path),
        )
        if (!response.ok && response.error.code === 'workspace-file/not-found')
          return undefined
        if (
          !response.ok ||
          response.value.path !== path ||
          response.value.truncated
        )
          throw new Error('无法读取步骤进度')
        return evidenceSteps(response.value.entries, count)
      },
      async watchSteps(id, onChange, signal) {
        if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('无效任务编号。')
        const files = ctx.remote.workspaceFiles
        if (!files.changes) return
        const root = list.getSnapshot().byId[sessionId]?.cwd
        for await (const frame of files.changes(
          sessionId,
          workspaceLocation(root, evidenceDir(id)),
          signal,
        )) {
          if (signal.aborted) return
          if (frame.kind === 'change' && 'absent' in frame.change) return
          onChange()
        }
      },
      async send(text, task, onRequest) {
        if (task) {
          const root = list.getSnapshot().byId[sessionId]?.cwd
          const paths = [
            ['docs/cases/' + task.path, task.version],
            [
              'config/env/' + task.environment.name + '.json',
              task.environment.version,
            ],
          ] as const
          await Promise.all(
            paths.map(async ([path, version]) => {
              const result = await ctx.remote.workspaceFiles.stat(
                sessionId,
                workspaceLocation(root, path),
              )
              if (
                !root ||
                !version ||
                !result.ok ||
                result.value.version !== version ||
                !insideWorkspace(root, result.value.absolutePath, path)
              )
                throw new Error(
                  path + ' 已变化或无法读取，请重新读取后制定新计划。',
                )
            }),
          )
        }
        if (
          active() !== sessionId ||
          ctx.sessions.binding(sessionId) !== binding
        )
          throw new Error('请重新选择工作区。')
        const submission = binding.session.beginSubmission({
          mode: 'queue',
          text,
          attachments: [],
        })
        try {
          await onRequest?.(submission.requestId)
          if (
            active() !== sessionId ||
            ctx.sessions.binding(sessionId) !== binding
          )
            throw new Error('会话已切换。')
          const reply = await binding.session.prompt(
            [{ type: 'text', text }],
            'queue',
            undefined,
            submission.requestId,
          )
          if (!reply.ok) throw new Error(reply.error?.message || '发送失败')
          return submission.requestId
        } catch (error) {
          submission.abandon()
          throw error
        }
      },
    }
  }
  return { active, subscribe, check }
}
