import { isNotice, MessageError } from '@/shared/messages'
import { parseProject } from '@/shared/project'
import type { ClientContext } from '@/types/dsh/client'
import type { Project } from '@/types/project'
import type { WorkspaceLocation } from '@deepseek-ai/dsh-api-workspace-files/types'

// DSH 0.4 本地文件请求使用绝对路径，目录响应仍返回工作区相对路径。
export function workspaceLocation(
  root: string | undefined,
  relative: string,
): WorkspaceLocation {
  if (!root || !/^(?:\/|[A-Za-z]:[\\/]|\\\\)/.test(root))
    throw new MessageError('error.reopenLocal')
  if (
    relative
      .split('/')
      .some(
        (part) => !part || part === '.' || part === '..' || /[\\:]/.test(part),
      )
  )
    throw new MessageError('error.relativePath')
  const sep = root.includes('\\') ? '\\' : '/'
  return {
    path: root.replace(/[\\/]$/, '') + sep + relative.replaceAll('/', sep),
  }
}

export function insideWorkspace(root: string, path: string, relative: string) {
  const normalize = (value: string) =>
    value.replaceAll('\\', '/').replace(/\/$/, '')
  return normalize(path) === normalize(root) + '/' + relative
}

export async function readWorkspaceBytes(
  files: ClientContext['remote']['workspaceFiles'],
  sessionId: string,
  root: string | undefined,
  path: string,
  limit = Infinity,
) {
  const reply = await files.readBytes(
    sessionId,
    workspaceLocation(root, path),
    {},
  )
  if (!reply.ok) return reply
  const { data, absolutePath, eof } = reply.value
  if (!root || !eof || !insideWorkspace(root, absolutePath, path))
    throw new MessageError('error.incomplete')
  // 先检查大小再读取 Blob，保留旧版 DSH 返回的字节视图及其偏移量。
  const size = 'size' in data ? data.size : data.byteLength
  if (size > limit) throw new MessageError('error.largeFile', { value: path })
  const bytes = ArrayBuffer.isView(data)
    ? data
    : new Uint8Array('arrayBuffer' in data ? await data.arrayBuffer() : data)
  return { ok: true as const, value: { ...reply.value, data: bytes } }
}

export async function requestProject(
  ctx: ClientContext,
  id: string,
  command: string,
): Promise<Project> {
  const root = ctx.sessions.list.getSnapshot().byId[id]?.cwd
  if (!root) throw new MessageError('error.openSession')
  if (command !== 'open') await runProjectCommand(ctx, id, command)
  const files = ctx.remote.workspaceFiles
  const directory = 'config/env'
  const listing = await files.list(id, workspaceLocation(root, directory))
  if (!listing.ok) {
    if (command === 'open' && listing.error.code === 'workspace-file/not-found')
      return { root, environments: [] }
    throw new Error(listing.error.message)
  }
  if (listing.value.truncated || listing.value.path !== directory)
    throw new MessageError('error.envFolder')
  try {
    const versions = new Map<string, string>()
    const project = await parseProject(
      listing.value.entries.map((entry) => entry.name),
      async (file) => {
        const path = directory + '/' + file
        const reply = await files.read(id, workspaceLocation(root, path), {})
        if (!reply.ok) throw new Error(reply.error.message)
        if (
          !reply.value.eof ||
          !insideWorkspace(root, reply.value.absolutePath, path)
        )
          throw new MessageError('error.envFile')
        versions.set(file, reply.value.version)
        return reply.value.text
      },
    )
    for (const env of project.environments) {
      const version = versions.get(env.name + '.json')
      if (version) Object.assign(env, { version })
    }
    return { root, ...project }
  } catch (error) {
    if (error instanceof SyntaxError)
      throw new MessageError('error.config', undefined, { cause: error })
    throw error
  }
}

export async function runProjectCommand(
  ctx: ClientContext,
  id: string,
  command: string,
) {
  const language = ctx.locale?.getSnapshot().active
  const flag = language
    ? '--locale=' + (language === 'zh' ? 'zh' : 'en') + ' --structured-errors '
    : ''
  const reply = await ctx.remote.commands.execute(
    id,
    '/caserelay ' + flag + command,
    [],
  )
  if (!reply.ok) throw new Error(reply.error.message)
  const result = reply.value?.result
  if (result?.kind === 'success') return result.text
  if (!result?.text) throw new MessageError('error.project')
  if (flag && result.text.startsWith('{')) {
    const notice = parseCommandError(result.text)
    if (notice) throw new MessageError(notice)
  }
  throw new Error(result.text)
}

function parseCommandError(text: string) {
  try {
    const value: unknown = JSON.parse(text)
    if (isNotice(value) && typeof value !== 'string') return value
  } catch {
    // Preserve unstructured diagnostics from DSH or a different plugin version.
  }
}
