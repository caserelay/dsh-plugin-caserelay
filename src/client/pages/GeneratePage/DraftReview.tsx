import { CaseMarkdown } from '@/client/components/CaseMarkdown'
import { Disclosure } from '@/client/components/Disclosure'
import { Button, Checkbox, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { complete, parseSteps } from '@/shared/steps'
import { CaseEditorPage } from '@/client/pages/CaseEditorPage'
import type { DraftPreviewProps, DraftReviewProps } from '@/types/ui/generation'

function Preview({ fields }: DraftPreviewProps) {
  return (
    <div>
      <b>{fields.title}</b>
      <p>
        {[
          fields.category,
          ...fields.tags,
          ...(fields.platforms?.length ? fields.platforms : ['pc', 'mb']).map(
            (p) => (p === 'pc' ? '电脑端' : '移动端'),
          ),
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <p className="draft-summary">{fields.summary}</p>
      <CaseMarkdown text={fields.body.trim()} />
    </div>
  )
}

export function DraftReview({
  options,
  proposal,
  store,
  saved,
  plan,
  reset,
}: DraftReviewProps) {
  const [rows, setRows] = useState(() =>
    proposal.drafts.map((d) => ({ ...d, selected: !d.original, receipt: '' })),
  )
  const [editing, setEditing] = useState<number>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [discard, setDiscard] = useState(false)
  const folder = proposal.folder
  const selected = rows.filter((r) => r.selected && !r.receipt)
  const done = rows.filter((r) => r.receipt)
  function patch(index: number, values: Partial<(typeof rows)[number]>) {
    setRows((old) => old.map((r, i) => (i === index ? { ...r, ...values } : r)))
    setDiscard(false)
  }

  async function save() {
    if (busy || !selected.length) return
    setBusy(true)
    setError('')
    let count = 0
    try {
      const { items: current, errors } = await store.load(folder)
      if (errors.length)
        throw new Error('目标目录有无法读取的用例，请检查文件后再保存。')
      const titles = new Set<string>()
      for (const { original, fields } of selected) {
        if (
          original &&
          !current.some(
            (i) => i.path === original.path && i.source === original.source,
          )
        )
          throw new Error(original.path + ' 已变更，请重新核对后生成。')
        if (
          titles.has(fields.title) ||
          current.some(
            (i) => i.title === fields.title && i.path !== original?.path,
          )
        )
          throw new Error(
            '标题重复，请修改或取消勾选「' + fields.title + '」。',
          )
        titles.add(fields.title)
        const outline = parseSteps(fields.body)
        if (!outline || !complete(outline.steps))
          throw new Error('请补全「' + fields.title + '」的操作与预期。')
      }
      for (const row of selected) {
        const fields =
          folder.startsWith('regression/') && proposal.key && !row.original
            ? { ...row.fields, jiraId: proposal.key }
            : row.fields
        const receipt = await store.save(folder, fields, row.original)
        patch(rows.indexOf(row), {
          receipt,
          selected: false,
        })
        count++
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败，请检查用例列表。')
    } finally {
      if (count) saved(folder + ' 已保存 ' + count + ' 条用例')
      setBusy(false)
    }
  }

  async function openPlan() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const { items } = await store.load(folder)
      const cases = done.map((row) => {
        const matches = items.filter(
          (i) =>
            i.path === folder + '/' + row.receipt &&
            i.title === row.fields.title &&
            i.body.replaceAll('\r\n', '\n') ===
              row.fields.body.replaceAll('\r\n', '\n'),
        )
        if (matches.length !== 1)
          throw new Error('已保存的用例发生变化，请到列表核对后执行。')
        return matches[0]
      })
      plan({ title: folder + ' · 已保存用例', items: cases })
    } catch (e) {
      setError(e instanceof Error ? e.message : '读取失败。')
    } finally {
      setBusy(false)
    }
  }

  if (editing !== undefined) {
    const row = rows[editing]
    return (
      <CaseEditorPage
        options={options}
        item={row.original}
        store={store}
        close={() => setEditing(undefined)}
        draft={{
          fields: row.fields,
          apply: (fields) => {
            patch(editing, { fields, selected: true })
            setEditing(undefined)
            setError('')
          },
        }}
      />
    )
  }

  return (
    <>
      <p>
        新增草稿默认勾选。请先对照原用例，再选择要修改的内容。保存前不会写入项目。
      </p>
      {!!proposal.questions.length && (
        <aside>
          <h2>待确认事项</h2>
          <ul>
            {proposal.questions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        </aside>
      )}
      {[false, true].map((update) => {
        const group = rows.filter((r) => !!r.original === update)
        return (
          !!group.length && (
            <section key={String(update)}>
              <h2>
                {update ? '修改' : '新增'}（{group.length}）
              </h2>
              {group.map((row) => {
                const index = rows.indexOf(row)
                return (
                  <article key={index}>
                    <header>
                      <Checkbox
                        label={row.fields.title}
                        checked={row.selected || !!row.receipt}
                        disabled={busy || !!row.receipt}
                        onChange={(selected) => patch(index, { selected })}
                      />
                      {row.receipt ? (
                        <Tag tone="success">
                          已保存 {row.receipt.slice(0, -3)}
                        </Tag>
                      ) : (
                        <Button
                          size="sm"
                          disabled={busy}
                          onClick={() => setEditing(index)}
                        >
                          编辑草稿
                        </Button>
                      )}
                    </header>
                    <p>
                      {row.original?.path} {row.fields.summary}
                    </p>
                    <Disclosure
                      title={update ? '对照原用例' : '查看步骤与预期'}
                    >
                      <div className="draft-columns">
                        {row.original && (
                          <section>
                            <h3>原用例</h3>
                            <Preview fields={row.original} />
                          </section>
                        )}
                        <section>
                          <h3>生成草稿</h3>
                          <Preview fields={row.fields} />
                        </section>
                      </div>
                    </Disclosure>
                  </article>
                )
              })}
            </section>
          )
        )
      })}
      {error && <p role="alert">{error}</p>}
      <footer>
        {done.length < rows.length && (
          <Button
            variant="primary"
            disabled={!selected.length || busy}
            onClick={() => void save()}
          >
            {busy ? '处理中…' : '保存所选（' + selected.length + '）'}
          </Button>
        )}
        {!!done.length && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void openPlan()}
          >
            制定执行计划（{done.length}）
          </Button>
        )}
        <Button
          disabled={busy}
          onClick={() =>
            done.length === rows.length || discard ? reset() : setDiscard(true)
          }
        >
          {discard ? '确认放弃未保存草稿' : '返回需求'}
        </Button>
        {discard && <Button onClick={() => setDiscard(false)}>取消</Button>}
      </footer>
    </>
  )
}
