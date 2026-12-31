import { msg } from '@/shared/messages'
import { useTranslation } from '@/client/i18n'
import { useState } from 'react'
import {
  Button,
  Input,
  IconPlusOutlineRegular,
  IconSearchOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useCatalog } from '@/client/hooks/useCases'
import { RulePreview } from '@/client/components/RulePreview'
import { FilterMenu } from '@/client/components/FilterMenu'
import { ListEmptyState } from '@/client/components/ListEmptyState'
import { RuleEditor } from './RuleEditor'
import type { CaseStore, RuleFile } from '@/types/cases'

export function RulesPage({ store }: { store: CaseStore }) {
  const t = useTranslation()
  const { library, loading, saved, ruleErrors, items } = useCatalog()
  const [editing, edit] = useState<RuleFile | 'new'>()
  const [query, search] = useState('')
  const [group, select] = useState('')
  const hasRules = library.length > 0
  function clearFilters() {
    search('')
    select('')
  }
  const groups = [...new Set(library.map((file) => file.key.split('/')[0]))]
  const counts = new Map<string, number>()
  for (const item of items)
    for (const key of item.rules ?? [])
      counts.set(key, (counts.get(key) ?? 0) + 1)
  const matches = library.filter(
    ({ key, title, body }) =>
      (!group || key.startsWith(group + '/')) &&
      [key, title, body].some((text) =>
        text.toLowerCase().includes(query.trim().toLowerCase()),
      ),
  )
  return (
    <section className="rule-library">
      <header>
        <h1>{t('rule.list')}</h1>
        {(hasRules || ruleErrors.length > 0) && (
          <Button
            disabled={loading}
            variant="primary"
            onClick={() => edit('new')}
          >
            {t('rule.new')}
          </Button>
        )}
      </header>
      {hasRules && (
        <div className="rule-search">
          <FilterMenu
            label={t('rule.group')}
            placeholder={t('rule.allGroups')}
            value={group}
            onChange={select}
            options={groups}
          />
          <Input
            aria-label={t('rule.search')}
            placeholder={t('rule.searchHint')}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </div>
      )}
      {matches.length > 0 && <small>{t('rule.info')}</small>}
      {ruleErrors.map((error) => (
        <p key={t.message(error)} role="alert">
          {t.message(error)}
        </p>
      ))}
      {loading && <p>{t('rule.loading')}</p>}
      {!loading && !hasRules && !ruleErrors.length && (
        <ListEmptyState
          badge={<IconPlusOutlineRegular size={16} />}
          title={t('rule.empty')}
          description={t('rule.emptyHint')}
          action={t('rule.new')}
          onAction={() => edit('new')}
        />
      )}
      {!loading && hasRules && !matches.length && (
        <ListEmptyState
          badge={<IconSearchOutlineRegular size={16} />}
          title={t('rule.noMatches')}
          description={t('rule.tryAgain')}
          action={t('common.resetFilters')}
          onAction={clearFilters}
        />
      )}
      {!loading &&
        matches.map((file) => (
          <article key={file.key}>
            <div>
              <RulePreview rule={file} folder={file.key} />
              <small>
                {t('rule.references', { count: counts.get(file.key) ?? 0 })}
              </small>
            </div>
            <Button size="sm" variant="outline" onClick={() => edit(file)}>
              {t('common.edit')}
            </Button>
          </article>
        ))}
      {editing && (
        <RuleEditor
          groups={groups}
          item={editing === 'new' ? undefined : editing}
          close={() => edit(undefined)}
          save={async (input) => {
            await store.saveRule(input)
            clearFilters()
            saved(msg(input.rule ? 'rule.saved' : 'rule.deleted'))
          }}
        />
      )}
    </section>
  )
}
