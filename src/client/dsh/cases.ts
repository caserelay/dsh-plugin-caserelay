import { errorNotice, msg, type Notice, MessageError } from '@/shared/messages'
import {
  caseFile,
  jiraPattern,
  slug,
  readCase,
  validFolder,
} from '@/shared/cases'
import {
  readWorkspaceBytes,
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
    if (!root) throw new MessageError('error.reopen')
    const paths: string[] = []
    const folders: string[] = []
    const errors: Notice[] = []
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
      if (!validFolder(folder)) throw new MessageError('error.caseDir')
      await visit(folder, [])
    } else {
      await visit('jira', [jiraPattern])
      await visit('regression', [slug, slug])
    }
    const items: CaseItem[] = []
    const library: RuleFile[] = []
    const ruleErrors: Notice[] = []
    async function list(path: string) {
      const result = await files.list(id, workspaceLocation(root!, path))
      if (!result.ok) {
        if (result.error.code === 'workspace-file/not-found') return []
        throw new Error(result.error.message)
      }
      if (result.value.path !== path || result.value.truncated)
        throw new MessageError('error.partialRead', { value: path })
      return result.value.entries
    }
    const rulePaths: string[] = []
    try {
      for (const group of await list('docs/rules')) {
        if (group.type !== 'directory') continue
        if (!validGroup(group.name)) {
          ruleErrors.push(msg('error.groupName', { value: group.name }))
          continue
        }
        for (const entry of await list('docs/rules/' + group.name)) {
          if (entry.type === 'directory') {
            ruleErrors.push(
              msg('error.legacyRule', { value: group.name + '/' + entry.name }),
            )
            continue
          }
          if (entry.type !== 'file' || !entry.name.endsWith('.md')) continue
          const key = group.name + '/' + entry.name.slice(0, -3)
          rulePaths.push(key)
        }
      }
    } catch (e) {
      ruleErrors.push(errorNotice(e, 'error.rulesLibrary'))
    }
    const fetchRule = async (key: string) => {
      try {
        if (!validRuleKey(key)) throw new MessageError('error.rulePattern')
        const path = rulePath(key)
        const reply = await readWorkspaceBytes(files, id, root, path)
        if (!reply.ok) throw new MessageError('error.readAllRules')
        const source = new TextDecoder('utf8', {
          fatal: true,
          ignoreBOM: true,
        }).decode(reply.value.data)
        library.push({ key, source, ...readRule(source) })
      } catch (e) {
        ruleErrors.push(
          msg('notice.context', {
            context: key,
            reason: errorNotice(e, 'error.readRule'),
          }),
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
        const reply = await readWorkspaceBytes(files, id, root, relative)
        if (!reply.ok) throw new MessageError('error.incompletePath')
        const source = new TextDecoder('utf-8', {
          fatal: true,
          ignoreBOM: true,
        }).decode(reply.value.data)
        const item = readCase(path, source)
        item.version = reply.value.version
        try {
          item.resolvedRules = resolveRules(item.rules ?? [], library)
        } catch (e) {
          item.ruleError = errorNotice(e, 'error.rule')
        }
        items.push(item)
      } catch (e) {
        errors.push(
          msg('notice.path', { path, reason: errorNotice(e, 'error.reading') }),
        )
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
    if (active() !== id) throw new MessageError('error.workspaceChanged')
    const input: SaveCaseRequest = {
      folder,
      fields,
      fromFolder: item?.path.slice(0, item.path.lastIndexOf('/')),
      copy,
      file: item?.path.split('/').pop(),
      source: item?.source ?? null,
    }
    const file = await runProjectCommand(
      ctx,
      id,
      'save-case ' + JSON.stringify(input),
    )
    if (!file || !caseFile.test(file)) throw new MessageError('error.savedId')
    return file
  }
  async function saveRule(input: SaveRuleRequest) {
    if (active() !== id) throw new MessageError('error.workspaceChanged')
    await runProjectCommand(ctx, id, 'save-rule ' + JSON.stringify(input))
  }
  async function remove(target: CaseItem | CaseItem[]) {
    if (active() !== id) throw new MessageError('error.workspaceChanged')
    const items = Array.isArray(target) ? target : [target]
    const refs = items.map(({ path, source }) => ({ path, source }))
    await runProjectCommand(ctx, id, 'delete-case ' + JSON.stringify(refs))
  }
  return { load, save, saveRule, remove }
}
