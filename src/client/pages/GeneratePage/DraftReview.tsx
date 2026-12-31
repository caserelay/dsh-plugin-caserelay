import {
  msg,
  originalText,
  errorNotice,
  type Notice,
  MessageError,
} from '@/shared/messages'
import { useTranslation } from '@/client/i18n'
import { loadSavedCases } from '@/client/dsh/generationSession'
import { CaseMarkdown } from '@/client/components/CaseMarkdown'
import { Disclosure } from '@/client/components/Disclosure'
import { Button, Checkbox, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { complete, parseSteps } from '@/shared/steps'
import { GenerationHeader } from './GenerationHeader'
import { DraftQuestions } from './DraftQuestions'
import { CaseEditorPage } from '@/client/pages/CaseEditorPage'
import type { DraftPreviewProps, DraftReviewProps } from '@/types/ui/generation'

function Preview({ fields }: DraftPreviewProps) {
  const t = useTranslation()
  return (
    <div>
      <b>{fields.title}</b>
      <p>
        {[
          fields.category,
          ...fields.tags,
          ...(fields.platforms?.length ? fields.platforms : ['pc', 'mb']).map(
            (p) => (p === 'pc' ? t('platform.desktop') : t('platform.mobile')),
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
  back,
  store,
  saved,
  plan,
  reset,
  update,
}: DraftReviewProps) {
  const t = useTranslation()
  const rows = proposal.drafts
  const [editing, setEditing] = useState<number>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Notice>('')
  const [discard, setDiscard] = useState(false)
  const folder = proposal.folder
  const selected = rows.filter((r) => r.selected && !r.receipt)
  const receipts = rows.map((row) => row.receipt).filter(Boolean)
  function patch(index: number, values: Partial<(typeof rows)[number]>) {
    update(index, values)
    setDiscard(false)
  }

  async function save() {
    if (busy || !selected.length) return
    setBusy(true)
    setError('')
    let count = 0
    try {
      const { items: current, errors } = await store.load(folder)
      if (errors.length) throw new MessageError('error.unreadableCases')
      const titles = new Set<string>()
      for (const { original, fields } of selected) {
        if (
          original &&
          !current.some(
            (i) => i.path === original.path && i.source === original.source,
          )
        )
          throw new MessageError('error.draftChanged', { path: original.path })
        if (
          titles.has(fields.title) ||
          current.some(
            (i) => i.title === fields.title && i.path !== original?.path,
          )
        )
          throw new MessageError('error.duplicateTitle', {
            title: fields.title,
          })
        titles.add(fields.title)
        const outline = parseSteps(fields.body)
        if (!outline || !complete(outline.steps))
          throw new MessageError('error.missingExpected', {
            title: fields.title,
          })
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
      setError(errorNotice(e, 'error.saveDrafts'))
    } finally {
      if (count) saved(msg('draft.saved', { folder, count }))
      setBusy(false)
    }
  }

  async function openPlan() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const cases = await loadSavedCases(store, folder, receipts)
      plan({
        title: originalText('notice.savedCases', { folder }),
        items: cases,
      })
    } catch (e) {
      setError(errorNotice(e, 'error.read'))
    } finally {
      setBusy(false)
    }
  }

  if (editing !== undefined) {
    const row = rows[editing]
    return (
      <>
        <GenerationHeader back={back} folder={folder} />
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
      </>
    )
  }

  return (
    <>
      <GenerationHeader back={back} folder={folder} error={error}>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() =>
            receipts.length === rows.length || discard
              ? reset()
              : setDiscard(true)
          }
        >
          {discard ? t('generate.discard') : t('generate.back')}
        </Button>
        {discard && (
          <Button onClick={() => setDiscard(false)}>
            {t('common.cancel')}
          </Button>
        )}
        {!!receipts.length && (
          <Button
            variant={receipts.length === rows.length ? 'primary' : 'outline'}
            disabled={busy}
            onClick={() => void openPlan()}
          >
            {t('draft.plan', { count: receipts.length })}
          </Button>
        )}
        {receipts.length < rows.length && (
          <Button
            variant="primary"
            disabled={!selected.length || busy}
            onClick={() => void save()}
          >
            {busy
              ? t('common.processing')
              : t('draft.save', { count: selected.length })}
          </Button>
        )}
      </GenerationHeader>
      {[false, true].map((update) => {
        const group = rows.filter((r) => !!r.original === update)
        return (
          !!group.length && (
            <section className="draft-group" key={String(update)}>
              <header>
                <h2>
                  {t('common.count', {
                    label: t(update ? 'generate.modified' : 'generate.new'),
                    count: group.length,
                  })}
                </h2>
                {group.some((row) => !row.receipt) && (
                  <span>
                    {update ? t('generate.review') : t('generate.default')}
                  </span>
                )}
              </header>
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
                          {t('common.saved')} {row.receipt.slice(0, -3)}
                        </Tag>
                      ) : (
                        <Button
                          size="sm"
                          disabled={busy}
                          onClick={() => setEditing(index)}
                        >
                          {t('editor.editDraft')}
                        </Button>
                      )}
                    </header>
                    <p className="draft-description">
                      {row.original?.path} {row.fields.summary}
                    </p>
                    <Disclosure
                      title={
                        update ? t('generate.compare') : t('generate.steps')
                      }
                    >
                      <div className="draft-columns">
                        {row.original && (
                          <section>
                            <h3>{t('generate.original')}</h3>
                            <Preview fields={row.original} />
                          </section>
                        )}
                        <section>
                          <h3>{t('generate.draft')}</h3>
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
      {!!proposal.questions.length && (
        <DraftQuestions
          questions={proposal.questions}
          defaultOpen={!rows.length}
        />
      )}
    </>
  )
}
