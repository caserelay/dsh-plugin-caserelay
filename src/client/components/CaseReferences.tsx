import { useTranslation } from '@/client/i18n'
import { Tag, useClipboardCopy } from '@deepseek-ai/dsh-client-ui-primitives'
import { caseId } from '@/client/utils/caseFilters'
import { platformOptions } from '@/shared/cases'
import type { CaseReferencesProps } from '@/types/ui/cases'

export function CaseReferences({ item, showJira = true }: CaseReferencesProps) {
  const t = useTranslation()
  const key = item.path.slice(0, -3)
  const { copied, onCopy } = useClipboardCopy(key)
  return (
    <div className="case-references">
      <button
        type="button"
        className="case-id"
        title={key}
        aria-label={t('case.copyKey') + ' ' + key}
        onClick={onCopy}
      >
        {copied ? t('common.copied') : caseId(item.path)}
      </button>
      <span className="case-platforms" aria-label={t('case.platform')}>
        {platformOptions
          .filter((p) => item.platforms.includes(p))
          .map((p) => (
            <span key={p} className={'case-platform ' + p}>
              <svg
                viewBox="0 0 16 16"
                width="14"
                height="14"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                aria-hidden="true"
              >
                {p === 'pc' ? (
                  <>
                    <rect x="1.5" y="2" width="13" height="9" rx="1.5" />
                    <path d="M8 11v3M5 14h6" />
                  </>
                ) : (
                  <>
                    <rect x="4" y="1" width="8" height="14" rx="1.5" />
                    <path d="M7.5 12.5h1" />
                  </>
                )}
              </svg>
              {p.toUpperCase()}
            </span>
          ))}
        {!item.platforms.length && <Tag>{t('common.unspecified')}</Tag>}
      </span>
      {showJira &&
        item.jira &&
        (item.jiraUrl ? (
          <a
            href={item.jiraUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={'Jira ' + item.jira}
          >
            {item.jira} <span aria-hidden="true">↗</span>
          </a>
        ) : (
          <span>{item.jira}</span>
        ))}
    </div>
  )
}
