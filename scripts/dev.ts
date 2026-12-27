import { mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execa, execaSync } from 'execa'
import { createBuilder } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const home = resolve(
  process.env.CASERELAY_DEV_HOME || join(homedir(), '.dsh-caserelay-dev'),
)
const workspace = join(home, 'workspace')
const env = { ...process.env, DSH_HOME: home }

function findCli() {
  const candidates = ['dsh']
  if (process.platform === 'darwin') {
    for (const dir of ['/Applications', join(homedir(), 'Applications')]) {
      candidates.push(
        join(
          dir,
          'DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh',
        ),
      )
    }
  }
  const cli = (process.env.DSH_BIN ? [process.env.DSH_BIN] : candidates).find(
    (bin) =>
      execaSync(bin, ['--version'], { env, stdio: 'ignore', reject: false })
        .exitCode === 0,
  )
  if (!cli)
    throw new Error(
      '无法启动 DSH，请将 dsh 加入 PATH 或设置 DSH_BIN 为 CLI 的绝对路径。',
    )
  return cli
}

const cli = findCli()
mkdirSync(workspace, { recursive: true })
const run = execa({ env, cwd: workspace, stdio: 'inherit' })
const patch = join(home, 'caserelay-dev.patch.yml')
const dist = join(root, 'dist')
// Only watch build output. Profile-relative ignore globs can exclude external checkouts.
writeFileSync(
  patch,
  `- id: hmr
  config:
    root: [${JSON.stringify(dist)}]
    ignored: []
`,
)

const builder = await createBuilder({
  root,
  build: { watch: {}, emptyOutDir: false },
})
const watchers: Array<{ close(): Promise<void> }> = []
async function watch(name: 'client' | 'host') {
  const watcher = await builder.build(builder.environments[name])
  if (!('on' in watcher)) throw new Error(name + ' 未启用监听构建')
  watchers.push(watcher)
  // DSH needs both entry files on disk before it loads a linked plugin.
  await new Promise<void>((resolve, reject) => {
    watcher.on('event', (event) => {
      if (event.code === 'BUNDLE_END') resolve()
      if (event.code === 'ERROR') reject(event.error)
    })
  })
}

try {
  await watch('client')
  await watch('host')
  await run(cli, ['web', '--dump-config'], {
    stdio: ['inherit', 'ignore', 'inherit'],
  })
  await run(cli, ['plugin', '--profile', 'web', 'add', root])
  await run(cli, [
    'web',
    '--patch',
    patch,
    '--host',
    '127.0.0.1',
    '--port',
    '0',
    ...process.argv.slice(2),
  ])
} finally {
  await Promise.all(watchers.map((watcher) => watcher.close()))
}
