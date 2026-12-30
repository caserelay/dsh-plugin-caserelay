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
    throw new Error('请重新打开本地工作区。')
  if (
    relative
      .split('/')
      .some(
        (part) => !part || part === '.' || part === '..' || /[\\:]/.test(part),
      )
  )
    throw new Error('工作区相对路径无效。')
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

export async function requestProject(
  ctx: ClientContext,
  id: string,
  command: string,
): Promise<Project> {
  const root = ctx.sessions.list.getSnapshot().byId[id]?.cwd
  if (!root) throw new Error('请先在本地工作区打开会话。')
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
    throw new Error('环境目录不完整或指向其他位置。')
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
          throw new Error('配置文件不完整或路径异常。')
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
      throw new Error('项目配置格式有误，请检查 JSON 文件。', { cause: error })
    throw error
  }
}

export async function runProjectCommand(
  ctx: ClientContext,
  id: string,
  command: string,
) {
  const reply = await ctx.remote.commands.execute(
    id,
    '/caserelay ' + command,
    [],
  )
  if (!reply.ok) throw new Error(reply.error.message)
  const result = reply.value?.result
  if (result?.kind !== 'success')
    throw new Error(result?.text || '项目操作失败。')
  return result.text
}
