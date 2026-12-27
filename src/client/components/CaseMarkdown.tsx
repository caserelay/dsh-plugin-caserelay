import { MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives'
import type { CaseMarkdownProps } from '@/types/ui/common'

const labels = {
  code: { copyLabel: '复制', copiedLabel: '已复制' },
  footnotes: '脚注',
}

export function CaseMarkdown({ text }: CaseMarkdownProps) {
  // Imported cases and generated drafts must not automatically fetch remote images.
  if (text.includes('![')) return <p className="task-text">{text}</p>
  return <MarkdownText text={text} variant="compact" labels={labels} />
}
