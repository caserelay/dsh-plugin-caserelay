import {
  lstat,
  realpath,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises'
import { parseProject, validateURL } from '../shared/project'
import { join } from 'node:path'

type Invocation = {
  rawInput: string
  agent: { session: { header: { cwd?: string } } }
}

type Result = { kind: 'success' | 'error'; text: string }

async function exists(path: string, directory: boolean) {
  const info = await lstat(path).catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
  if (!info) return false
  if (directory ? !info.isDirectory() : !info.isFile()) {
    throw new Error('请检查项目目录和配置文件，暂不支持符号链接。')
  }
  return true
}

async function initialize(root: string, site: string, baseURL: string) {
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,79}$/u.test(site)) {
    throw new Error(
      '项目名称应以文字或数字开头，可包含空格、点、下划线和短横线。',
    )
  }
  validateURL(baseURL)
  const config = join(root, 'config')
  if (!(await exists(config, true))) await mkdir(config)
  const temp = await mkdtemp(join(config, '.caserelay-'))
  try {
    await writeFile(
      join(temp, 'default.json'),
      JSON.stringify({ site }, null, 2) + '\n',
    )
    await writeFile(
      join(temp, 'development.json'),
      JSON.stringify({ baseURL }, null, 2) + '\n',
    )
    await rename(temp, join(config, 'env'))
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
}

export async function projectCommand({
  agent,
  rawInput,
}: Invocation): Promise<Result> {
  try {
    const cwd = agent.session.header.cwd
    if (!cwd) throw new Error('请先在本地工作区打开会话。')
    const root = await realpath(cwd)
    const config = join(root, 'config')
    const env = join(config, 'env')
    const present = (await exists(config, true)) && (await exists(env, true))
    const input = rawInput.trim()
    if (input.startsWith('create ')) {
      if (present) throw new Error('已发现环境目录，请重新读取项目。')
      const { site, baseURL } = JSON.parse(input.slice(7))
      if (typeof site !== 'string' || typeof baseURL !== 'string')
        throw new Error('请填写名称和网址。')
      await initialize(root, site.trim(), baseURL.trim())
    } else if (input !== 'open') {
      throw new Error('请从 CaseRelay 面板打开或创建项目。')
    } else if (!present) {
      return { kind: 'success', text: '尚未创建项目。' }
    }
    const project = await parseProject(await readdir(env), async (file) => {
      const path = join(env, file)
      if (!(await exists(path, false))) throw new Error('缺少配置文件 ' + file)
      return readFile(path, 'utf8')
    })
    return {
      kind: 'success',
      text:
        input === 'open'
          ? '已读取项目，共 ' + project.environments.length + ' 个环境。'
          : '已创建测试项目。',
    }
  } catch (error) {
    const text =
      error instanceof SyntaxError
        ? '项目配置格式有误，请检查 JSON 文件。'
        : error instanceof Error
          ? error.message
          : '无法读取工作区，请检查访问权限。'
    return { kind: 'error', text }
  }
}
