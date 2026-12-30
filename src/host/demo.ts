import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { demoFolder } from '@/shared/demo'
import samples from '@/host/examples/todomvc.json'
import rules from '@/host/examples/rules.json'

const marker = '.caserelay-todomvc'
const signature = 'CaseRelay TodoMVC v1\n'
const baseURL = 'https://demo.playwright.dev/todomvc/#/'

export async function prepareDemo(root: string) {
  const target = join(root, demoFolder)
  const existing = await lstat(target).catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
  if (existing) {
    const flag = join(target, marker)
    if (
      existing.isDirectory() &&
      (await lstat(flag).then(
        (info) => info.isFile(),
        () => false,
      )) &&
      (await readFile(flag, 'utf8')) === signature
    )
      return '已打开上次的 TodoMVC 示例。'
    throw new Error(
      '示例目录已被占用，未改动任何文件。请直接打开已有项目或选择其他工作区。',
    )
  }
  const temp = await mkdtemp(join(root, '.caserelay-demo-'))
  try {
    const config = join(temp, 'config', 'env')
    await mkdir(config, { recursive: true })
    await writeFile(
      join(config, 'default.json'),
      JSON.stringify({ site: 'TodoMVC' }, null, 2) + '\n',
    )
    for (const env of ['development', 'ft', 'pre'])
      await writeFile(
        join(config, env + '.json'),
        JSON.stringify({ baseURL }, null, 2) + '\n',
      )
    for (const [folder, files] of Object.entries({ cases: samples, rules })) {
      for (const [path, body] of Object.entries(files)) {
        const file = join(temp, 'docs', folder, path)
        await mkdir(dirname(file), { recursive: true })
        await writeFile(file, body)
      }
    }
    await writeFile(join(temp, '.gitignore'), '/.caserelay/\n')
    await writeFile(join(temp, marker), signature)
    await rename(temp, target)
    return '已创建 TodoMVC 示例项目。'
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
}
