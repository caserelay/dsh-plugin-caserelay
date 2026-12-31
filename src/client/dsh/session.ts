import { MessageError } from '@/shared/messages'
import type { FileUploadValue } from '@deepseek-ai/dsh-client-file-upload/client'
import { caseStore } from '@/client/dsh/cases'
import { TaskActivity } from '@/client/tasks/activity'
import { planBatch } from '@/client/utils/batch'
import { requestProject, runProjectCommand } from '@/client/dsh/project'
import { dependencyStore } from '@/client/dsh/dependencies'
import { jobStore } from '@/client/dsh/jobs'
import { reportStore } from '@/client/dsh/reports'
import { insideWorkspace, workspaceLocation } from '@/client/dsh/project'
import { evidenceDir, evidenceSteps, readScreenshot } from '@/client/dsh/probe'
import type { ClientContext } from '@/types/dsh/client'
import type { Acceptance, CheckSession } from '@/types/execution'
import type { Dispatch } from '@/types/jobs'
import type { EventEntry } from '@/types/dsh/events'

function matchesPrompt(run: Dispatch, blocks?: readonly unknown[]) {
  const first = blocks?.[0]
  return (
    !!first &&
    typeof first === 'object' &&
    'type' in first &&
    first.type === 'text' &&
    'text' in first &&
    typeof first.text === 'string' &&
    first.text.startsWith('[CaseRelay ' + run.id + '] [steps:')
  )
}

function ownsActiveTurn(run: Dispatch, entries: readonly EventEntry[]) {
  // DSH 会把 time-context 等上下文也写成 user/message。只检查本轮最后一条用户请求。
  for (let i = entries.length - 1; i >= 0; i--) {
    const { type, data } = entries[i].event
    if (type === 'turn/start' || type === 'turn/end') return false
    if (type !== 'user/message' || data.source?.kind !== 'user') continue
    return (
      data.source.rpcId === run.requestId && matchesPrompt(run, data.content)
    )
  }
  return false
}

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
    function isCurrent() {
      return (
        active() === sessionId && ctx.sessions.binding(sessionId) === binding
      )
    }
    async function verifyTarget(task: Acceptance) {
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
            throw new MessageError('error.planRead', { value: path })
        }),
      )
    }
    const reports = reportStore(ctx, sessionId, isCurrent)
    return {
      verifyTarget,
      dependencies: dependencyStore(async () => {
        if (!isCurrent()) return
        const response = await runProjectCommand(ctx, sessionId, 'dependencies')
        if (isCurrent()) return response
      }),
      async sharedTargets(folder) {
        const project = await requestProject(ctx, sessionId, 'open')
        const { items } = await caseStore(ctx, sessionId, active).load(folder)
        return (task) =>
          planBatch(
            items.filter((item) => item.path === task.path),
            project,
            task.environment.name,
            task.platform,
          )[0]?.task
      },
      sessionId,
      reports,
      jobs: jobStore(ctx, sessionId, isCurrent),
      async cancelRun(run) {
        if (run.sessionId !== sessionId || !isCurrent()) return 'unconfirmed'
        const ownsTurn = () =>
          ownsActiveTurn(run, binding.eventSource.getSnapshot().entries)
        // cancel 会中断整个活动轮次。尚未开始的请求只能按消息 ID 单独撤回。
        if (!ownsTurn()) {
          const state = await ctx.remote.session.state({
            sessionId: binding.session.sessionId,
          })
          if (!isCurrent()) return 'unconfirmed'
          const item =
            state.ok &&
            state.value.queue?.find(
              (message) =>
                message.placement === 'queued' &&
                message.rpcId === run.requestId &&
                matchesPrompt(run, message.content),
            )
          if (item) {
            const removed = await binding.session.updateQueue(item.id, {
              kind: 'remove',
            })
            if (removed.ok) return 'removed'
          }
          // 查询或撤回期间可能刚好出队，再检查一次执行权。
          if (!isCurrent() || !ownsTurn()) return 'unconfirmed'
        }
        return (await binding.session.cancel()).ok ? 'requested' : 'unconfirmed'
      },
      events: binding.eventSource,
      screenshot: (id: string, step?: number) =>
        readScreenshot(
          ctx,
          sessionId,
          id,
          step,
          step ? reports.asset(id, step) : undefined,
        ),
      async steps(id: string, count: number) {
        if (!/^[a-f0-9-]{36}$/.test(id)) throw new MessageError('error.taskId')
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
          throw new MessageError('error.stepProgress')
        return evidenceSteps(response.value.entries, count)
      },
      async watchSteps(id, onChange, signal) {
        if (!/^[a-f0-9-]{36}$/.test(id)) throw new MessageError('error.taskId')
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
      async send(message, task, onRequest) {
        if (task) await verifyTarget(task)
        if (!isCurrent()) throw new MessageError('error.reselect')
        const { text, files } =
          typeof message === 'string' ? { text: message, files: [] } : message
        const uploads: FileUploadValue[] = []
        for (const file of files) {
          const result = await ctx.fileUpload.upload(
            binding.session.sessionId,
            file,
            file.name,
          )
          if (!isCurrent()) throw new MessageError('error.generateSession')
          if (!result.ok)
            throw new MessageError('notice.attachment', {
              name: file.name,
              detail: result.error.message,
            })
          uploads.push(result.value)
        }
        // DSH 用文件元数据展示待发送的消息，实际请求只携带同一会话的上传回执。
        const submission = binding.session.beginSubmission({
          mode: 'queue',
          text,
          attachments: uploads.map(({ file }) => ({
            type: 'file',
            value: file,
          })),
        })
        try {
          await onRequest?.(submission.requestId)
          if (!isCurrent()) throw new MessageError('error.session')
          const reply = await binding.session.prompt(
            [
              { type: 'text', text },
              ...uploads.map(({ receiptId }) => ({
                type: 'file' as const,
                receiptId,
              })),
            ],
            'queue',
            undefined,
            submission.requestId,
          )
          if (!reply.ok)
            throw reply.error?.message
              ? new Error(reply.error.message)
              : new MessageError('error.send')
          return submission.requestId
        } catch (error) {
          submission.abandon()
          throw error
        }
      },
    }
  }
  return {
    active,
    subscribe,
    check,
    activity: new TaskActivity(),
    events: (id: string) => ctx.sessions.binding(id)?.eventSource,
  }
}

export type SessionStore = ReturnType<typeof createSessionStore>
