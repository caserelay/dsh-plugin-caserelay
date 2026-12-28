import { parseReport, reportFolder, reportId } from '@/shared/reports'
import { insideWorkspace, workspaceLocation } from '@/client/dsh/project'
import type { ClientContext, FileEntry } from '@/types/dsh/client'
import type { Recording, Report } from '@/types/reports'

export function reportStore(ctx: ClientContext, id: string) {
  const files = ctx.remote.workspaceFiles
  const listeners = new Set<() => void>()
  const waiting = new Map<string, Recording>()
  const handoffs = new Set<() => void>()
  return {
    waiting,
    wait(run: Recording) {
      waiting.set(run.id, run)
      handoffs.forEach((fn) => fn())
    },
    onWaiting(callback: () => void) {
      handoffs.add(callback)
      return () => handoffs.delete(callback)
    },
    subscribe(callback: () => void) {
      listeners.add(callback)
      return () => {
        listeners.delete(callback)
      }
    },
    async save(report: Report) {
      const reply = await ctx.remote.commands.execute(
        id,
        '/caserelay save-report ' + JSON.stringify(report),
        [],
      )
      if (!reply.ok) throw new Error(reply.error.message)
      if (reply.value?.result?.kind !== 'success')
        throw new Error(reply.value?.result?.text || '保存失败。')
      listeners.forEach((fn) => fn())
    },
    async load() {
      const root = ctx.sessions.list.getSnapshot().byId[id]?.cwd ?? ''
      if (!root) throw new Error('请重新打开工作区。')
      const list = await files.list(id, workspaceLocation(root, reportFolder))
      const reports: Report[] = []
      const errors: string[] = []
      if (!list.ok) {
        if (list.error.code === 'workspace-file/not-found')
          return { reports, errors }
        throw new Error(list.error.message)
      }
      if (list.value.path !== reportFolder) throw new Error('报告目录无效。')
      if (list.value.truncated) errors.push('目录过大，部分报告未加载。')
      const entries = list.value.entries.filter(
        (e) =>
          e.type === 'file' &&
          e.name.endsWith('.json') &&
          reportId.test(e.name.slice(0, -5)),
      )
      async function read({ name }: Pick<FileEntry, 'name'>) {
        const path = reportFolder + '/' + name
        try {
          const reply = await files.readBytes(
            id,
            workspaceLocation(root, path),
            {},
          )
          if (
            !reply.ok ||
            !reply.value.eof ||
            reply.value.data.length > 1024 * 1024 ||
            !insideWorkspace(root, reply.value.absolutePath, path)
          )
            throw new Error()
          const report = parseReport(
            JSON.parse(new TextDecoder().decode(reply.value.data)),
          )
          if (name !== report.id + '.json') throw new Error()
          reports.push(report)
        } catch {
          errors.push('无法读取 ' + name)
        }
      }
      for (let i = 0; i < entries.length; i += 6)
        await Promise.all(entries.slice(i, i + 6).map(read))
      return { reports: reports.sort((a, b) => b.started - a.started), errors }
    },
  }
}
