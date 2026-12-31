import { useTranslation } from '@/client/i18n'
import { CaseMarkdown } from '@/client/components/CaseMarkdown'
import { Disclosure } from '@/client/components/Disclosure'
import type { BusinessRule } from '@/types/cases'

export function RulePreview({
  rule,
  folder,
}: {
  rule: BusinessRule
  folder?: string
}) {
  const t = useTranslation()
  return (
    <div className="rule-preview">
      <Disclosure
        title={[t('rule.list'), folder, rule.title].filter(Boolean).join(' · ')}
      >
        <div className="rule-content">
          <CaseMarkdown text={rule.body} />
        </div>
      </Disclosure>
    </div>
  )
}
