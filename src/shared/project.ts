import { MessageError } from '@/shared/messages'
export function validateURL(value: string) {
  const url = URL.parse(value)
  if (
    !url ||
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    /\s/.test(value)
  ) {
    throw new MessageError('error.url')
  }
  return value
}

export async function parseProject(
  files: string[],
  read: (file: string) => Promise<string>,
) {
  async function field(file: string, name: string) {
    const value = JSON.parse(await read(file))?.[name]
    if (typeof value !== 'string' || !value.trim())
      throw new MessageError('error.configField', { value: name })
    return value
  }
  const site = await field('default.json', 'site')
  const environments = []
  for (const file of files.sort()) {
    if (
      !file.endsWith('.json') ||
      /^(default|local(?:-.*)?|custom-environment-variables)\.json$/.test(file)
    )
      continue
    const url = validateURL(await field(file, 'baseURL'))
    environments.push({
      name: file.slice(0, -5),
      origin: new URL(url).origin,
      baseURL: url,
    })
  }

  return { site, environments }
}
