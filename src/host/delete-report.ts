import {
  frontmatter,
  validCaseKey,
  markdown,
  readMarkdownReport,
} from '@/shared/markdown-report'
import { legacyReportFolder, parseReport, reportFolder } from '@/shared/reports'
import { removeFiles, withProjectWrite } from './edits'
import { assertNotRunning } from './jobs'
import {
  legacyReports,
  listProjectFiles,
  projectFile,
  readProjectText,
  readPublished,
} from './report-files'
import { reportCounts } from './reports'
import type { Report } from '@/types/reports'

function parse(path: string, source: string) {
  if (path.startsWith(legacyReportFolder + '/')) {
    const r = parseReport(JSON.parse(source.replace(/^\uFEFF/, '')))
    if (path === legacyReportFolder + '/' + r.id + '.json') return r
  } else if (path.startsWith(reportFolder + '/')) {
    const relative = path.slice(reportFolder.length + 1)
    const r = readMarkdownReport(relative, source)
    if ('id' in r) {
      const prefix = r.environment + '/' + r.path.slice(0, -3) + '_'
      if (/^[\w.-]+\.md$/.test(relative.slice(prefix.length))) return r
    }
  }
  throw new Error('只能删除用例报告明细。')
}

async function checkRetests(
  root: string,
  reports: Report[],
  files: ReadonlySet<string>,
  ids: ReadonlySet<string>,
) {
  const message =
    '有关联复测，请一并勾选后续复测报告，或先从最新一次复测开始删除。'
  for (const report of reports) {
    if (!report.batchId) continue
    const key = report.path.slice(0, -3)
    const dir = report.environment + '/' + key.slice(0, key.lastIndexOf('/'))
    const prefix = key.slice(key.lastIndexOf('/') + 1) + '_'
    for (const file of await listProjectFiles(root, reportFolder + '/' + dir)) {
      if (
        !file.isFile() ||
        !file.name.startsWith(prefix) ||
        !file.name.endsWith('.md')
      )
        continue
      const relative = dir + '/' + file.name
      if (files.has(reportFolder + '/' + relative)) continue
      const r = await readPublished(root, relative)
      if (
        !r ||
        !('id' in r) ||
        !r.originalBatchId ||
        r.platform !== report.platform
      )
        continue
      if (
        r.originalBatchId === report.batchId ||
        (r.originalBatchId === report.originalBatchId &&
          (r.started > report.started ||
            (r.started === report.started && r.batchId! > report.batchId)))
      )
        throw new Error(report.path + ' ' + message)
    }
  }
  for await (const r of legacyReports(root)) {
    if (!r.retest || files.has(legacyReportFolder + '/' + r.id + '.json'))
      continue
    if (ids.has(r.retest.previous) || ids.has(r.retest.original))
      throw new Error(r.path + ' ' + message)
  }
}

// Skills 的汇总使用 Markdown 表格记录分批计划，保留计划并撤下对应明细链接。
function updateTable(
  body: string,
  removed: ReadonlySet<string>,
  batchId: string,
  total: number,
) {
  const lines = body.split(/\r?\n/)
  const keys: string[] = []
  const counts = new Map<
    string,
    {
      total: number
      PASS: number
      FAIL: number
      BLOCKED: number
      remaining: number
    }
  >()
  let found = 0
  for (const [i, line] of lines.entries()) {
    const row =
      /^\| (\d+) \| (\[([^\]]+)\]\([^)]+\)) \| (PASS|FAIL|BLOCKED|待执行) \| (.+) \|$/.exec(
        line,
      )
    if (!row) continue
    const [, group, link, path, status, result] = row
    keys.push(path)
    if (
      removed.has(path) &&
      result === '[查看报告](../' + path + '_' + batchId + '.md)'
    ) {
      lines[i] = '| ' + group + ' | ' + link + ' | 待执行 | — |'
      found++
    }
    const c = counts.get(group) ?? {
      total: 0,
      PASS: 0,
      FAIL: 0,
      BLOCKED: 0,
      remaining: 0,
    }
    c.total++
    if (removed.has(path) || status === '待执行') c.remaining++
    else if (status === 'PASS' || status === 'FAIL' || status === 'BLOCKED')
      c[status]++
    counts.set(group, c)
  }
  if (
    found !== removed.size ||
    new Set(keys).size !== total ||
    keys.length !== total
  )
    throw new Error('无法安全更新批次清单，请检查汇总文件。')
  return {
    keys,
    body: lines
      .map((line) => {
        const group = /^\|(\d+)\|(?:\d+\|){5}$/.exec(line)?.[1]
        const c = group && counts.get(group)
        return c
          ? [
              '',
              group,
              c.total,
              c.PASS,
              c.FAIL,
              c.BLOCKED,
              c.remaining,
              '',
            ].join('|')
          : line
      })
      .join('\n'),
  }
}

async function updateSummary(
  root: string,
  reports: Report[],
  files: { path: string; source?: string }[],
) {
  const r = reports[0]
  if (!r.batchId) return []
  const relative = r.environment + '/batches/' + r.batchId + '.md'
  const path = reportFolder + '/' + relative
  const before = await readProjectText(root, path)
  if (before === undefined) return []
  const summary = readMarkdownReport(relative, before)
  if (
    !('caseKeys' in summary) ||
    (summary.platform &&
      reports.some((item) => item.platform !== summary.platform))
  )
    throw new Error('报告与批次不匹配。')
  const removed = new Set(reports.map((item) => item.path.slice(0, -3)))
  let keys = summary.caseKeys
  let body = before
    .replace(/^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, '')
    .trim()
  if (!keys.length) {
    const table = updateTable(body, removed, r.batchId, summary.total)
    keys = table.keys
    body = table.body
    if (!keys.every(validCaseKey)) throw new Error('批次中的用例路径无效。')
  }
  const plan = new Set(keys)
  for (const key of removed) {
    if (!plan.has(key)) throw new Error('报告不在该批次清单中。')
  }
  const counts = await reportCounts(
    root,
    r.environment,
    r.batchId,
    keys,
    removed,
  )
  const file = (await projectFile(root, path))!.file
  if (!counts.completed) {
    files.push({ path: file, source: before })
    return []
  }
  const after = markdown({ ...frontmatter(before), ...counts }, body)
  return [{ path: file, before, after }]
}

type DeleteTarget = { path: string; source: string }

export function deleteReport(
  root: string,
  target: DeleteTarget | DeleteTarget[],
) {
  return withProjectWrite(root, async () => {
    const items = Array.isArray(target) ? target : [target]
    if (!items.length) throw new Error('没有可删除的报告。')
    const reports: Report[] = []
    const ids = new Set<string>()
    const paths = new Set<string>()
    const files: { path: string; source?: string }[] = []
    const batches = new Map<string, Report[]>()
    for (const item of items) {
      if (typeof item?.path !== 'string' || typeof item.source !== 'string')
        throw new Error('报告参数无效。')
      const { path, source } = item
      const r = parse(path, source)
      if (paths.has(path) || ids.has(r.id)) throw new Error('报告重复：' + path)
      if ((await readProjectText(root, path)) !== source)
        throw new Error(r.path + ' 报告已变化，请刷新后再删除。')
      paths.add(path)
      ids.add(r.id)
      reports.push(r)
      files.push({ path: (await projectFile(root, path))!.file, source })

      if (r.batchId) {
        const batch = batches.get(r.batch) ?? []
        batch.push(r)
        batches.set(r.batch, batch)
      }
      // 仅删除 Markdown 解析器校验过的本次专属截图，保留本地取证和共享附件。
      if (path.startsWith(reportFolder + '/')) {
        for (const asset of new Set(Object.values(r.assets ?? {}))) {
          const entry = await projectFile(root, reportFolder + '/' + asset)
          if (entry?.stat) files.push({ path: entry.file })
        }
      }
    }
    await assertNotRunning(root, new Set(reports.map((r) => r.path)), ids)
    await checkRetests(root, reports, paths, ids)
    // 同一批次只重算一次，全部校验通过后再暂存文件、写入汇总。
    const edits = []
    for (const batch of batches.values())
      edits.push(...(await updateSummary(root, batch, files)))
    await removeFiles(files, edits)
  })
}
