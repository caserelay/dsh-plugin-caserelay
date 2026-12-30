import { jiraPattern } from '@/shared/cases'

export async function readMaterial(file: File) {
  if (!/\.(md|markdown|txt)$/i.test(file.name) || file.size > 256 * 1024)
    throw new Error('请选择 256 KiB 以内的 Markdown 或 TXT 文件。')
  const bytes = await file.arrayBuffer()
  let value: string
  try {
    value = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new Error('请使用 UTF-8 编码的文本文件。')
  }
  if (!value.trim() || value.includes('\0'))
    throw new Error('文件为空或包含无法读取的内容。')
  return value
}

export interface MaterialFile {
  file: File
  jiraKeys: string[]
}

// 只保留文件与显式标注的 Jira 编号，正文不拼入提示词。
export async function prepareFile(file: File): Promise<MaterialFile> {
  const text = await readMaterial(file)
  const jiraKeys: string[] = []
  for (const line of text.split(/\r?\n/)) {
    const match = /^jira(?:\s*编号|Id)?\s*[:：]\s*(.+)$/i.exec(line.trim())
    if (!match) continue
    jiraKeys.push(match[1].trim().toUpperCase())
  }
  return { file, jiraKeys }
}

// 多份材料指向不同工单时，由用户决定归档位置。
export function materialJira(files: readonly MaterialFile[]) {
  const keys = new Set(files.flatMap(({ jiraKeys }) => jiraKeys))
  const [key] = keys
  if (keys.size === 1 && jiraPattern.test(key)) return key
}
