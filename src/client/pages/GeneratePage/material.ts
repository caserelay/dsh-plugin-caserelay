import { MessageError } from '@/shared/messages'
import { jiraPattern } from '@/shared/cases'

export async function readMaterial(file: File) {
  if (!/\.(md|markdown|txt)$/i.test(file.name))
    throw new MessageError('error.fileType')
  if (file.size > 256 * 1024) throw new MessageError('error.textSize')
  const bytes = await file.arrayBuffer()
  let value: string
  try {
    value = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new MessageError('error.encoding')
  }
  if (!value.trim() || value.includes('\0'))
    throw new MessageError('error.content')
  return value
}

export interface MaterialFile {
  file: File
  jiraKeys: string[]
}

// 表格原样交给 DSH，插件只检查文件名和大小。
export async function prepareFile(file: File): Promise<MaterialFile> {
  if (/\.(xlsx|xls|csv)$/i.test(file.name)) {
    if (!file.size) throw new MessageError('error.emptyFile')
    const csv = /\.csv$/i.test(file.name)
    if (file.size > (csv ? 256 * 1024 : 5 * 1024 * 1024))
      throw new MessageError(csv ? 'error.csvSize' : 'error.excelSize')
    return { file, jiraKeys: [] }
  }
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
