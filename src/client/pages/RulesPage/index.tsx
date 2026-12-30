import { useState } from 'react'
import { Button, Input } from '@deepseek-ai/dsh-client-ui-primitives'
import { useCatalog } from '@/client/hooks/useCases'
import { RulePreview } from '@/client/components/RulePreview'
import { FilterMenu } from '@/client/components/FilterMenu'
import { RuleEditor } from './RuleEditor'
import type { CaseStore, RuleFile } from '@/types/cases'

export function RulesPage({ store }: { store: CaseStore }) {
  const { library, loading, saved, ruleErrors, items } = useCatalog()
  const [editing, edit] = useState<RuleFile | 'new'>()
  const [query, search] = useState('')
  const [group, select] = useState('')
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
        <h1>业务规则</h1>
        <Button
          disabled={loading}
          variant="primary"
          onClick={() => edit('new')}
        >
          新建规则
        </Button>
      </header>
      <div className="rule-search">
        <FilterMenu
          label="规则分组"
          placeholder="全部分组"
          value={group}
          onChange={select}
          options={groups}
        />
        <Input
          aria-label="搜索规则"
          placeholder="搜索规则标题、路径或正文"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      <small>按组自动编号。在用例中设置默认规则，或在执行时临时追加。</small>
      {ruleErrors.map((error) => (
        <p key={error} role="alert">
          {error}
        </p>
      ))}
      {loading ? (
        <p>正在读取规则…</p>
      ) : !matches.length ? (
        <p>
          {library.length
            ? '没有匹配的规则。'
            : '暂无规则。新建后，可在用例中设为默认规则或在执行时临时添加。'}
        </p>
      ) : (
        matches.map((file) => (
          <article key={file.key}>
            <div>
              <RulePreview rule={file} folder={file.key} />
              <small>{counts.get(file.key) ?? 0} 条用例引用</small>
            </div>
            <Button size="sm" variant="outline" onClick={() => edit(file)}>
              编辑
            </Button>
          </article>
        ))
      )}
      {editing && (
        <RuleEditor
          groups={groups}
          item={editing === 'new' ? undefined : editing}
          close={() => edit(undefined)}
          save={async (input) => {
            await store.saveRule(input)
            search('')
            select('')
            saved(input.rule ? '已保存业务规则。' : '已删除业务规则。')
          }}
        />
      )}
    </section>
  )
}
