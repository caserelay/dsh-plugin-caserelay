import { readMarkdownReport, type Summary } from '@/shared/markdown-report'
import type { Job } from '@/types/jobs'
import { linkArchive } from '@/shared/archive'
import {
  parseReport,
  reportFolder,
  legacyReportFolder,
  reportId,
  environmentPattern,
} from '@/shared/reports'
import {
  insideWorkspace,
  workspaceLocation,
  runProjectCommand,
} from '@/client/dsh/project'
import type { ClientContext } from '@/types/dsh/client'
import type { Recording, Report } from '@/types/reports'

export function reportStore(
  ctx: ClientContext,
  id: string,
  isCurrent = () => true,
) {
  const originals = new WeakMap<Report, { path: string; source: string }>()
  const files = ctx.remote.workspaceFiles
  const listeners = new Set<() => void>()
  const waiting = new Map<string, Recording>()
  const handoffs = new Set<() => void>()
  const assets = new Map<string, Record<number, string>>()
  return {
    asset: (id: string, n: number) => assets.get(id)?.[n],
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
    async remove(target: Report | Report[]) {
      if (!isCurrent()) throw new Error('工作区已切换。')
      const items = Array.isArray(target) ? target : [target]
      // 刚完成的任务可能仍使用内存中的回执，整批只补读一次归档。
      const saved = items.some((r) => !originals.has(r))
        ? new Map((await this.load()).reports.map((r) => [r.id, r]))
        : undefined
      const inputs = items.map((report) => {
        const input = originals.get(report)
        if (input) return input
        const r = saved?.get(report.id)
        if (
          !r ||
          r.path !== report.path ||
          r.started !== report.started ||
          r.environment !== report.environment ||
          r.platform !== report.platform ||
          r.status !== report.status
        )
          throw new Error('报告已变化，请刷新后再删除。')
        return originals.get(r)!
      })
      if (!isCurrent()) throw new Error('工作区已切换。')
      await runProjectCommand(
        ctx,
        id,
        'delete-report ' +
          JSON.stringify(Array.isArray(target) ? inputs : inputs[0]),
      )
    },
    async load(jobs: Job[] = []) {
      const root = ctx.sessions.list.getSnapshot().byId[id]?.cwd ?? ''
      if (!root) throw new Error('请重新打开工作区。')
      const reports: Report[] = [],
        errors: string[] = [],
        paths: string[] = []
      const plans = new Map<string, Summary>()
      const ids = new Set<string>()
      async function visit(dir: string, depth: number) {
        const list = await files.list(id, workspaceLocation(root, dir))
        if (!list.ok) {
          if (list.error.code !== 'workspace-file/not-found')
            errors.push(list.error.message)
          return
        }
        if (list.value.path !== dir) throw new Error('报告目录无效。')
        if (list.value.truncated)
          errors.push(dir + ' 目录过大，部分报告未加载。')
        for (const e of list.value.entries) {
          if (!e.name || /[\\/:]/.test(e.name) || e.name.startsWith('.'))
            continue
          const path = dir + '/' + e.name
          if (dir === legacyReportFolder) {
            if (
              e.type === 'file' &&
              e.name.endsWith('.json') &&
              reportId.test(e.name.slice(0, -5))
            )
              paths.push(path)
          } else if (
            e.type === 'directory' &&
            depth < 4 &&
            !(depth === 3 && dir.split('/').at(-2) === 'jira') &&
            (depth === 0
              ? environmentPattern.test(e.name)
              : depth !== 1 ||
                ['jira', 'regression', 'batches'].includes(e.name))
          ) {
            await visit(path, depth + 1)
          } else if (e.type === 'file' && depth >= 2 && e.name.endsWith('.md'))
            paths.push(path)
        }
      }
      async function read(path: string) {
        try {
          const reply = await files.readBytes(
            id,
            workspaceLocation(root, path),
            {},
          )
          if (
            !reply.ok ||
            !reply.value.eof ||
            reply.value.data.length > 4 * 1024 * 1024 ||
            !insideWorkspace(root, reply.value.absolutePath, path)
          )
            throw new Error()
          const source = new TextDecoder('utf-8', {
            fatal: true,
            ignoreBOM: true,
          }).decode(reply.value.data)
          const legacy = path.startsWith(legacyReportFolder + '/')
          const item = legacy
            ? parseReport(JSON.parse(source.replace(/^\uFEFF/, '')))
            : readMarkdownReport(path.slice(reportFolder.length + 1), source)
          if (!('id' in item)) {
            plans.set(item.batch, item)
            return
          }
          if (legacy && path !== legacyReportFolder + '/' + item.id + '.json')
            throw new Error()
          if (ids.has(item.id)) {
            if (!legacy) errors.push('重复报告编号 ' + item.id)
            return
          }
          ids.add(item.id)
          originals.set(item, { path, source })
          reports.push(item)
        } catch {
          errors.push('无法读取 ' + path)
        }
      }
      for (const directory of [reportFolder, legacyReportFolder]) {
        paths.length = 0
        await visit(directory, 0)
        for (let i = 0; i < paths.length; i += 6)
          await Promise.all(paths.slice(i, i + 6).map(read))
      }
      linkArchive(jobs, reports, plans)
      assets.clear()
      for (const r of reports) if (r.assets) assets.set(r.id, r.assets)
      return { reports: reports.sort((a, b) => b.started - a.started), errors }
    },
  }
}
