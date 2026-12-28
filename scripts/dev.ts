import { once } from 'node:events'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createServer, isIP } from 'node:net'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execa } from 'execa'
import minimist from 'minimist'
import { createBuilder } from 'vite'

const args = process.argv.slice(2)
const { host, port = '3080' } = minimist(args, {
  string: ['host', 'port'],
})
const address = host ?? '127.0.0.1'
if (
  typeof address !== 'string' ||
  !isIP(address) ||
  address === '0.0.0.0' ||
  address === '::'
)
  throw new Error('--host 需要指定本机的具体 IP 地址')
if (typeof port !== 'string' || !/^\d+$/.test(port) || Number(port) > 65535)
  throw new Error('--port 需要指定一个 0 到 65535 之间的整数')

async function devPort(host: string, port: string) {
  if (Number(port) === 0) return '0'
  const server = createServer()
  try {
    server.listen(Number(port), host)
    await once(server, 'listening')
    return port
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw error
    console.log(`端口 ${port} 已被占用，改用系统分配的空闲端口。`)
    return '0'
  } finally {
    server.close()
  }
}

const root = fileURLToPath(new URL('..', import.meta.url))
const source = `link:${root.replaceAll('\\', '/')}`
const home = resolve(
  process.env.CASERELAY_DEV_HOME || join(homedir(), '.dsh-caserelay-dev'),
)
const workspace = join(home, 'workspace')
mkdirSync(workspace, { recursive: true })
const run = execa({
  cwd: workspace,
  env: { DSH_HOME: home },
  stdio: 'inherit',
})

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
  await run('dsh', ['web', '--dump-config'], {
    stdio: ['inherit', 'ignore', 'inherit'],
  })
  await run('dsh', ['plugin', '--profile', 'web', 'add', source])
  // 保留 --no-open 等 DSH 参数的原始值和顺序。
  if (host === undefined) args.unshift('--host', address)
  const selected = await devPort(address, port)
  const index = args.findIndex(
    (arg) => arg === '--port' || arg.startsWith('--port='),
  )
  if (index < 0) args.unshift('--port', selected)
  else args.splice(index, args[index] === '--port' ? 2 : 1, '--port', selected)
  await run('dsh', ['web', '--patch', patch, ...args])
} finally {
  await Promise.all(watchers.map((watcher) => watcher.close()))
}
