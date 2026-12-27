import type { Outline, Step } from '@/types/cases'

export const blankBody =
  '\n## 测试目标\n\n\n## 前置条件\n\n\n## 测试数据\n\n\n## 操作步骤\n\n1. \n\n## 预期结果\n\n1. \n\n## 取证要点\n\n\n## 数据清理\n\n'

function numbered(content: string) {
  const lines = content.trim().split(/\r?\n/)
  const values: string[] = []
  for (const [index, line] of lines.entries()) {
    const match = /^(\d+)\.(?:[ \t]+(.*)|$)/.exec(line)
    if (!match || Number(match[1]) !== index + 1) return
    values.push(match[2] || '')
  }
  return values
}

// Only pair unambiguous lists. Leave rich Markdown to the source editor.
export function parseSteps(body: string): Outline | undefined {
  if (/^\s*(?:```|~~~)/m.test(body)) return
  const [intro, ...chunks] = body.split(/(?=^## )/m)
  if (intro.startsWith('## ')) chunks.unshift(intro)
  const sections = chunks.map((chunk) => {
    const end = chunk.indexOf('\n')
    return {
      heading: chunk.slice(3, end < 0 ? undefined : end).trim(),
      content: end < 0 ? '' : chunk.slice(end + 1),
    }
  })
  if (new Set(sections.map((s) => s.heading)).size !== sections.length) return
  const get = (name: string) =>
    numbered(sections.find((s) => s.heading === name)?.content ?? '')
  const actions = get('操作步骤'),
    expected = get('预期结果')
  if (!actions || !expected || actions.length !== expected.length) return
  return {
    intro: intro.startsWith('## ') ? '' : intro,
    sections,
    steps: actions.map((action, i) => ({ action, expected: expected[i] })),
  }
}

export function formatSteps(outline: Outline) {
  const { intro, sections, steps } = outline
  return (
    intro +
    sections
      .map(({ heading, content }) => {
        const key =
          heading === '操作步骤'
            ? 'action'
            : heading === '预期结果'
              ? 'expected'
              : undefined
        const value = key
          ? '\n' +
            steps.map((step, i) => i + 1 + '. ' + step[key]).join('\n') +
            '\n\n'
          : content
        return '## ' + heading + '\n' + value
      })
      .join('')
  )
}

export function complete(steps: Step[]) {
  return (
    steps.length > 0 &&
    steps.every((step) => step.action.trim() && step.expected.trim())
  )
}
