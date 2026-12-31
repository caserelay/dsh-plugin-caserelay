import {
  MessageError,
  dictionaryText,
  renderNotice,
  errorNotice,
  msg,
} from '@/shared/messages'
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
    throw new MessageError('error.symlink')
  }
  return true
}

async function initialize(root: string, site: string, baseURL: string) {
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,79}$/u.test(site)) {
    throw new MessageError('error.name')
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
  // Panel callers request structured errors. Interactive commands return readable text.
  const locale = /^--locale=(en|zh)\s+(?:(--structured-errors)\s+)?/.exec(
    rawInput.trimStart(),
  )
  const t = dictionaryText(locale?.[1] === 'en' ? 'en' : 'zh')
  if (locale) rawInput = rawInput.trimStart().slice(locale[0].length)
  try {
    const cwd = agent.session.header.cwd
    if (!cwd) throw new MessageError('error.openSession')
    if (rawInput.trim() === 'dependencies')
      return {
        kind: 'success',
        text: JSON.stringify(await checkDependencies(agent, cwd)),
      }
    const root = await realpath(cwd)
    if (rawInput.trim() === 'demo')
      return { kind: 'success', text: await prepareDemo(root, t) }
    const config = join(root, 'config')
    const env = join(config, 'env')
    const present = (await exists(config, true)) && (await exists(env, true))
    const input = rawInput.trim()
    if (input.startsWith('environment ')) {
      if (!present) throw new MessageError('error.createFirst')
      const { name, baseURL, previous } = JSON.parse(input.slice(12))
      if (
        typeof name !== 'string' ||
        !/^[a-z][a-z0-9_-]{0,49}$/.test(name) ||
        /^(default|local(?:-.*)?|custom-environment-variables)$/.test(name) ||
        typeof baseURL !== 'string'
      )
        throw new MessageError('error.envName')
      validateURL(baseURL)
      const file = join(env, name + '.json')
      if (previous === null) {
        if (await exists(file, false)) throw new MessageError('error.envExists')
        await writeFile(file, JSON.stringify({ baseURL }, null, 2) + '\n', {
          flag: 'wx',
        })
      } else {
        if (typeof previous !== 'string' || !(await exists(file, false)))
          throw new MessageError('error.envChanged')
        const original = await readFile(file, 'utf8')
        const data = JSON.parse(original)
        if (data.baseURL !== previous)
          throw new MessageError('error.envChanged')
        const temp = await mkdtemp(join(env, '.update-'))
        try {
          const pending = join(temp, 'environment.json')
          await writeFile(
            pending,
            JSON.stringify({ ...data, baseURL }, null, 2) + '\n',
            { mode: (await lstat(file)).mode },
          )
          if ((await readFile(file, 'utf8')) !== original)
            throw new MessageError('error.envChanged')
          await rename(pending, file)
        } finally {
          await rm(temp, { recursive: true, force: true })
        }
      }
      return { kind: 'success', text: t('project.envSaved') }
    }
    if (input.startsWith('save-job ')) {
      if (!present) throw new MessageError('error.openProjectHint')
      await withProjectWrite(root, () =>
        saveJob(root, JSON.parse(input.slice('save-job '.length))),
      )
      return { kind: 'success', text: t('project.updated') }
    }
    if (input.startsWith('delete-job ')) {
      if (!present) throw new MessageError('error.openProjectHint')
      await deleteJob(root, JSON.parse(input.slice('delete-job '.length)))
      return { kind: 'success', text: t('project.taskRemoved') }
    }
    if (input.startsWith('delete-case ')) {
      if (!present) throw new MessageError('error.openProjectHint')
      await deleteCase(root, JSON.parse(input.slice('delete-case '.length)))
      return { kind: 'success', text: t('project.deletedCase') }
    }
    if (input.startsWith('delete-report ')) {
      if (!present) throw new MessageError('error.openProjectHint')
      await deleteReport(root, JSON.parse(input.slice('delete-report '.length)))
      return { kind: 'success', text: t('project.deletedReport') }
    }
    if (input.startsWith('save-report ')) {
      if (!present) throw new MessageError('error.openProjectHint')
      await saveReport(root, JSON.parse(input.slice('save-report '.length)))
      return { kind: 'success', text: t('project.reportSaved') }
    }
    if (input.startsWith('save-rule ')) {
      if (!present) throw new MessageError('error.openProjectHint')
      await saveRule(root, JSON.parse(input.slice('save-rule '.length)))
      return { kind: 'success', text: t('project.rulesUpdated') }
    }
    if (input.startsWith('save-case ')) {
      if (!present) throw new MessageError('error.openProjectHint')
      const name = await saveCase(root, JSON.parse(input.slice(10)))
      return { kind: 'success', text: name }
    }
    if (input.startsWith('create ')) {
      if (present) throw new MessageError('error.envFound')
      const { site, baseURL } = JSON.parse(input.slice(7))
      if (typeof site !== 'string' || typeof baseURL !== 'string')
        throw new MessageError('error.nameUrl')
      await initialize(root, site.trim(), baseURL.trim())
    } else if (input !== 'open') {
      throw new MessageError('error.panel')
    } else if (!present) {
      return { kind: 'success', text: t('project.none') }
    }
    const project = await parseProject(await readdir(env), async (file) => {
      const path = join(env, file)
      if (!(await exists(path, false)))
        throw new MessageError('error.missingConfig', { value: file })
      return readFile(path, 'utf8')
    })
    return {
      kind: 'success',
      text:
        input === 'open'
          ? t('project.count', { count: project.environments.length })
          : t('project.created'),
    }
  } catch (error) {
    const failure =
      error instanceof SyntaxError
        ? msg('error.config')
        : errorNotice(error, 'error.permissions')
    return {
      kind: 'error',
      text:
        locale?.[2] && typeof failure !== 'string'
          ? JSON.stringify(failure)
          : renderNotice(failure, t),
    }
  }
}
