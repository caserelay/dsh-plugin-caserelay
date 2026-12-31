import { useTranslation } from '@/client/i18n'
import { MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives'
import type { CaseMarkdownProps } from '@/types/ui/common'

export function CaseMarkdown({ text }: CaseMarkdownProps) {
  const t = useTranslation()
  const labels = {
    code: { copyLabel: t('common.copy'), copiedLabel: t('common.copied') },
    footnotes: t('markdown.footnotes'),
  }

  // Imported cases and generated drafts must not automatically fetch remote images.
  if (text.includes('![')) return <p className="task-text">{text}</p>
  return <MarkdownText text={text} variant="compact" labels={labels} />
}
