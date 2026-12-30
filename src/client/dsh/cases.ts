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
import { validGroup, validRuleKey } from '@/shared/rule-refs'
import { readRule, rulePath, resolveRules } from '@/shared/rules'
import type {
  RuleFile,
  SaveRuleRequest,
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
      if (folder.startsWith('regression/')) folders.push(folder)
      for (const entry of await list(path)) {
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
    const library: RuleFile[] = []
    const ruleErrors: string[] = []
    async function list(path: string) {
      const result = await files.list(id, workspaceLocation(root!, path))
      if (!result.ok) {
        if (result.error.code === 'workspace-file/not-found') return []
        throw new Error(result.error.message)
      }
      if (result.value.path !== path || result.value.truncated)
        throw new Error('无法完整读取 ' + path)
      return result.value.entries
    }
    const rulePaths: string[] = []
    try {
      for (const group of await list('docs/rules')) {
        if (group.type !== 'directory') continue
        if (!validGroup(group.name)) {
          ruleErrors.push('无效规则分组：' + group.name)
          continue
        }
        for (const entry of await list('docs/rules/' + group.name)) {
          if (entry.type === 'directory') {
            ruleErrors.push(
              '请将 ' +
                group.name +
                '/' +
                entry.name +
                ' 下的规则迁移到 分组/RULE-0001.md，并更新用例的 rules。',
            )
            continue
          }
          if (entry.type !== 'file' || !entry.name.endsWith('.md')) continue
          const key = group.name + '/' + entry.name.slice(0, -3)
          rulePaths.push(key)
        }
      }
    } catch (e) {
      ruleErrors.push(e instanceof Error ? e.message : '无法读取规则库。')
    }
    const fetchRule = async (key: string) => {
      try {
        if (!validRuleKey(key)) throw new Error('请使用 RULE-0001.md 格式')
        const path = rulePath(key)
        const reply = await files.readBytes(
          id,
          workspaceLocation(root, path),
          {},
        )
        if (
          !reply.ok ||
          !reply.value.eof ||
          !insideWorkspace(root, reply.value.absolutePath, path)
        )
          throw new Error('无法完整读取业务规则。')
        const source = new TextDecoder('utf8', {
          fatal: true,
          ignoreBOM: true,
        }).decode(reply.value.data)
        library.push({ key, source, ...readRule(source) })
      } catch (e) {
        ruleErrors.push(
          key + ' · ' + (e instanceof Error ? e.message : '规则读取失败'),
        )
      }
    }
    for (let i = 0; i < rulePaths.length; i += 6)
      await Promise.all(rulePaths.slice(i, i + 6).map(fetchRule))
    library.sort((a, b) =>
      a.key.localeCompare(b.key, undefined, { numeric: true }),
    )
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
        item.version = reply.value.version
        try {
          item.resolvedRules = resolveRules(item.rules ?? [], library)
        } catch (e) {
          item.ruleError = e instanceof Error ? e.message : '无法读取规则。'
        }
        items.push(item)
      } catch (e) {
        errors.push(path + ' ' + (e instanceof Error ? e.message : '无法读取'))
      }
    }
    for (let i = 0; i < paths.length; i += 6)
      await Promise.all(paths.slice(i, i + 6).map(read))
    return {
      library,
      ruleErrors,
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
  async function saveRule(input: SaveRuleRequest) {
    if (active() !== id) throw new Error('工作区已切换。')
    await runProjectCommand(ctx, id, 'save-rule ' + JSON.stringify(input))
  }
  async function remove(target: CaseItem | CaseItem[]) {
    if (active() !== id) throw new Error('工作区已切换。')
    const items = Array.isArray(target) ? target : [target]
    const refs = items.map(({ path, source }) => ({ path, source }))
    await runProjectCommand(ctx, id, 'delete-case ' + JSON.stringify(refs))
  }
  return { load, save, saveRule, remove }
}
