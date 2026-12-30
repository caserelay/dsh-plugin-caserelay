import { constants } from 'node:fs'
import { access, stat } from 'node:fs/promises'
import { delimiter, isAbsolute, join } from 'node:path'
import type { BrowserDependencies } from '@/shared/dependencies'
import type { CommandInvocation } from '@/types/dsh/host'

async function skillStatus(
  agent: CommandInvocation['agent'],
  cwd: string,
): Promise<BrowserDependencies['skill']> {
  try {
    // 与 DSH 的 Skill 工具使用相同的 Agent 作用域，包含当前项目和用户安装的 Skill。
    const skills = agent.ctx?.get('skills')
    if (!skills) return 'unknown'
    const skill = await skills.get('ego-browser', {
      scope: agent,
      cwd,
      signal: AbortSignal.timeout(5000),
    })
    if (!skill) return 'missing'
    return skill.invocation.modelInvocable ? 'ready' : 'disabled'
  } catch {
    return 'unknown'
  }
}

// 仅核对命令在宿主 PATH 中是否可用，不执行项目提供的程序或自动启动浏览器。
export async function cliStatus(
  path = process.env.PATH ?? '',
): Promise<BrowserDependencies['cli']> {
  const file = process.platform === 'win32' ? 'ego-browser.exe' : 'ego-browser'
  let inaccessible = false
  for (const part of path.split(delimiter)) {
    const dir = part.replace(/^"(.*)"$/, '$1')
    if (!isAbsolute(dir)) continue
    const target = join(dir, file)
    try {
      if (!(await stat(target)).isFile()) continue
      await access(target, constants.X_OK)
      return 'ready'
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code !== 'ENOENT' && code !== 'ENOTDIR') inaccessible = true
    }
  }
  return inaccessible ? 'unknown' : 'missing'
}

export async function checkDependencies(
  agent: CommandInvocation['agent'],
  cwd: string,
): Promise<BrowserDependencies> {
  const [skill, cli] = await Promise.all([skillStatus(agent, cwd), cliStatus()])
  return { skill, cli }
}
