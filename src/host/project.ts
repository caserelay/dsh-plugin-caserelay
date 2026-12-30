import { checkDependencies } from '@/host/dependencies'
import { saveJob } from '@/host/jobs'
import { deleteJob } from '@/host/delete-job'
import { saveReport } from '@/host/reports'
import { prepareDemo } from '@/host/demo'
import { deleteReport } from '@/host/delete-report'
import { withProjectWrite } from '@/host/edits'
import { deleteCase, saveCase } from '@/host/cases'
import { saveRule } from '@/host/rules'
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
import { parseProject, validateURL } from '@/shared/project'
import { join } from 'node:path'
import type { CommandInvocation, CommandResult } from '@/types/dsh/host'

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
    const ignore = join(root, '.gitignore')
    if (!(await exists(ignore, false)))
      await writeFile(ignore, '/.caserelay/\n', { flag: 'wx' })
    await rename(temp, join(config, 'env'))
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
}

export async function projectCommand({
  agent,
  rawInput,
}: CommandInvocation): Promise<CommandResult> {
  try {
    const cwd = agent.session.header.cwd
    if (!cwd) throw new Error('请先在本地工作区打开会话。')
    if (rawInput.trim() === 'dependencies')
      return {
        kind: 'success',
        text: JSON.stringify(await checkDependencies(agent, cwd)),
      }
    const root = await realpath(cwd)
    if (rawInput.trim() === 'demo')
      return { kind: 'success', text: await prepareDemo(root) }
    const config = join(root, 'config')
    const env = join(config, 'env')
    const present = (await exists(config, true)) && (await exists(env, true))
    const input = rawInput.trim()
    if (input.startsWith('environment ')) {
      if (!present) throw new Error('请先创建项目。')
      const { name, baseURL, previous } = JSON.parse(input.slice(12))
      if (
        typeof name !== 'string' ||
        !/^[a-z][a-z0-9_-]{0,49}$/.test(name) ||
        /^(default|local(?:-.*)?|custom-environment-variables)$/.test(name) ||
        typeof baseURL !== 'string'
      )
        throw new Error('请使用小写字母开头的环境名，避开保留名称。')
      validateURL(baseURL)
      const file = join(env, name + '.json')
      if (previous === null) {
        if (await exists(file, false))
          throw new Error('环境已存在，请重新读取。')
        await writeFile(file, JSON.stringify({ baseURL }, null, 2) + '\n', {
          flag: 'wx',
        })
      } else {
        if (typeof previous !== 'string' || !(await exists(file, false)))
          throw new Error('环境已变化，请重新读取。')
        const original = await readFile(file, 'utf8')
        const data = JSON.parse(original)
        if (data.baseURL !== previous)
          throw new Error('环境已变化，请重新读取。')
        const temp = await mkdtemp(join(env, '.update-'))
        try {
          const pending = join(temp, 'environment.json')
          await writeFile(
            pending,
            JSON.stringify({ ...data, baseURL }, null, 2) + '\n',
            { mode: (await lstat(file)).mode },
          )
          if ((await readFile(file, 'utf8')) !== original)
            throw new Error('环境已变化，请重新读取。')
          await rename(pending, file)
        } finally {
          await rm(temp, { recursive: true, force: true })
        }
      }
      return { kind: 'success', text: '已保存测试环境。' }
    }
    if (input.startsWith('save-job ')) {
      if (!present) throw new Error('请先打开项目。')
      await withProjectWrite(root, () =>
        saveJob(root, JSON.parse(input.slice('save-job '.length))),
      )
      return { kind: 'success', text: '已更新执行任务。' }
    }
    if (input.startsWith('delete-job ')) {
      if (!present) throw new Error('请先打开项目。')
      await deleteJob(root, JSON.parse(input.slice('delete-job '.length)))
      return { kind: 'success', text: '已删除任务文件。' }
    }
    if (input.startsWith('delete-case ')) {
      if (!present) throw new Error('请先打开项目。')
      await deleteCase(root, JSON.parse(input.slice('delete-case '.length)))
      return { kind: 'success', text: '已删除用例。' }
    }
    if (input.startsWith('delete-report ')) {
      if (!present) throw new Error('请先打开项目。')
      await deleteReport(root, JSON.parse(input.slice('delete-report '.length)))
      return { kind: 'success', text: '已删除报告。' }
    }
    if (input.startsWith('save-report ')) {
      if (!present) throw new Error('请先打开项目。')
      await saveReport(root, JSON.parse(input.slice('save-report '.length)))
      return { kind: 'success', text: '验收报告已保存。' }
    }
    if (input.startsWith('save-rule ')) {
      if (!present) throw new Error('请先打开项目。')
      await saveRule(root, JSON.parse(input.slice('save-rule '.length)))
      return { kind: 'success', text: '已更新业务规则。' }
    }
    if (input.startsWith('save-case ')) {
      if (!present) throw new Error('请先打开项目。')
      const name = await saveCase(root, JSON.parse(input.slice(10)))
      return { kind: 'success', text: name }
    }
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
