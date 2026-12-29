import {
  caseFile,
  jiraPattern,
  slug,
  readCase,
  validFolder,
} from '@/shared/cases'
import {
  insideWorkspace,
  workspaceLocation,
  runProjectCommand,
} from '@/client/dsh/project'
import { readRule, ruleFolder, rulePath } from '@/shared/rules'
import type {
  BusinessRule,
  CaseFields,
  CaseItem,
  SaveCaseRequest,
} from '@/types/cases'
import type { ClientContext } from '@/types/dsh/client'

export function caseStore(
  ctx: ClientContext,
  id: string,
  active: () => string | undefined,
) {
  const files = ctx.remote.workspaceFiles
  async function load(folder?: string) {
    const root = ctx.sessions.list.getSnapshot().byId[id]?.cwd
    if (!root) throw new Error('请重新打开工作区。')
    const paths: string[] = []
    const folders: string[] = []
    const errors: string[] = []
    async function visit(folder: string, levels: RegExp[]) {
      const path = 'docs/cases/' + folder
      const list = await files.list(id, workspaceLocation(root, path))
      if (!list.ok) {
        if (list.error.code === 'workspace-file/not-found') return
        throw new Error(list.error.message)
      }
      if (list.value.path !== path || list.value.truncated)
        throw new Error('无法完整读取 ' + path)
      if (folder.startsWith('regression/')) folders.push(folder)
      for (const entry of list.value.entries) {
        if (
          levels.length &&
          entry.type === 'directory' &&
          levels[0].test(entry.name)
        )
          await visit(folder + '/' + entry.name, levels.slice(1))
        if (
          !levels.length &&
          entry.type === 'file' &&
          caseFile.test(entry.name)
        )
          paths.push(folder + '/' + entry.name)
      }
    }
    if (folder !== undefined) {
      if (!validFolder(folder)) throw new Error('用例目录无效。')
      await visit(folder, [])
    } else {
      await visit('jira', [jiraPattern])
      await visit('regression', [slug, slug])
    }
    const items: CaseItem[] = []
    const rules = new Map<
      string,
      Promise<Pick<CaseItem, 'rule' | 'ruleSource' | 'ruleError'>>
    >()
    async function loadRule(directory: string) {
      const path = rulePath(directory)
      try {
        const reply = await files.readBytes(
          id,
          workspaceLocation(root, path),
          {},
        )
        if (!reply.ok && reply.error.code === 'workspace-file/not-found')
          return {}
        if (
          !reply.ok ||
          !reply.value.eof ||
          !insideWorkspace(root!, reply.value.absolutePath, path)
        )
          throw new Error('无法完整读取业务规则。')
        const ruleSource = new TextDecoder('utf8', {
          fatal: true,
          ignoreBOM: true,
        }).decode(reply.value.data)
        return { ruleSource, rule: readRule(ruleSource) }
      } catch (e) {
        return {
          ruleError:
            path + ' · ' + (e instanceof Error ? e.message : '规则读取失败'),
        }
      }
    }
    async function read(path: string) {
      try {
        const relative = 'docs/cases/' + path
        const reply = await files.readBytes(
          id,
          workspaceLocation(root, relative),
          {},
        )
        if (
          !reply.ok ||
          !reply.value.eof ||
          !insideWorkspace(root!, reply.value.absolutePath, relative)
        )
          throw new Error('文件不完整或路径异常。')
        const source = new TextDecoder('utf-8', {
          fatal: true,
          ignoreBOM: true,
        }).decode(reply.value.data)
        const item = readCase(path, source)
        const directory = ruleFolder(path)
        if (!rules.has(directory)) rules.set(directory, loadRule(directory))
        items.push({
          ...item,
          version: reply.value.version,
          ...(await rules.get(directory)),
        })
      } catch (e) {
        errors.push(path + ' ' + (e instanceof Error ? e.message : '无法读取'))
      }
    }
    for (let i = 0; i < paths.length; i += 6)
      await Promise.all(paths.slice(i, i + 6).map(read))
    return {
      folders,
      items: items.sort((a, b) =>
        a.path.localeCompare(b.path, undefined, { numeric: true }),
      ),
      errors,
    }
  }
  async function save(
    folder: string,
    fields: CaseFields,
    item?: CaseItem,
    copy = false,
  ) {
    if (active() !== id) throw new Error('工作区已切换。')
    const input: SaveCaseRequest = {
      folder,
      fields,
      fromFolder: item?.path.slice(0, item.path.lastIndexOf('/')),
      copy,
      file: item?.path.split('/').pop(),
      source: item?.source ?? null,
    }
    const reply = await ctx.remote.commands.execute(
      id,
      '/caserelay save-case ' + JSON.stringify(input),
      [],
    )
    if (!reply.ok) throw new Error(reply.error.message)
    const result = reply.value?.result
    if (result?.kind !== 'success')
      throw new Error(result?.text || '保存失败。')
    if (!result.text || !caseFile.test(result.text))
      throw new Error('无法确认已保存的用例编号，请重新读取列表。')
    return result.text
  }
  async function saveRule(item: CaseItem, rule: BusinessRule | null) {
    if (active() !== id) throw new Error('工作区已切换。')
    const input = {
      folder: ruleFolder(item.path),
      previous: item.ruleSource ?? null,
      rule,
    }
    await runProjectCommand(ctx, id, 'save-rule ' + JSON.stringify(input))
  }
  return { load, save, saveRule }
}
