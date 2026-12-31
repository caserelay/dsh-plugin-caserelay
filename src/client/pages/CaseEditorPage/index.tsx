import { msg, errorNotice, type Notice } from '@/shared/messages'
import { useTranslation } from '@/client/i18n'
import { RulePicker } from '@/client/components/RulePicker'
import {
  Button,
  Input,
  IconChecklistOutlineRegular,
  IconCodeOutlineRegular,
  IconListPenOutlineRegular,
  IconSaveOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { CaseDestination } from '@/client/components/CaseDestination'
import { ChoiceInput } from '@/client/components/ChoiceInput'
import { PlatformPicker } from '@/client/components/PlatformPicker'
import { appendTags } from '@/client/utils/caseTags'
import { initialTarget, targetFolder } from '@/client/utils/caseTarget'
import { platformOptions } from '@/shared/cases'
import { StepEditor } from '@/client/pages/CaseEditorPage/StepEditor'
import { blankBody, parseSteps, formatSteps, complete } from '@/shared/steps'
import type { CaseEditorPageProps } from '@/types/ui/cases'

export function CaseEditorPage({
  options,
  item,
  folders = [],
  copy = false,
  store,
  draft,
  close,
}: CaseEditorPageProps) {
  const t = useTranslation()
  const initial = draft?.fields ?? item
  const [target, setTarget] = useState(() => initialTarget(item, copy))
  const [jira, setJira] = useState(item?.jira || '')
  const regression = target.stage === 'regression'
  const fixedIssue = item?.path.startsWith('jira/')
  const current = item?.path.slice(0, item.path.lastIndexOf('/'))
  const moving =
    !!item &&
    !copy &&
    current !==
      (regression
        ? 'regression/' + target.module + '/' + target.feature
        : 'jira/' + jira)
  const [title, setTitle] = useState(initial?.title || '')
  const [summary, setSummary] = useState(initial?.summary || '')
  const [category, setCategory] = useState(initial?.category || '')
  const [rules, setRules] = useState(initial?.rules ?? item?.rules ?? [])
  const [tags, setTags] = useState(() => [...new Set(initial?.tags)])
  const [tagInput, setTagInput] = useState('')
  const [platforms, setPlatforms] = useState<string[]>(() =>
    initial?.platforms?.length ? initial.platforms : [...platformOptions],
  )
  const [body, setBody] = useState(initial?.body ?? blankBody)
  const [outline, setOutline] = useState(() => parseSteps(body))
  const [raw, setRaw] = useState(!outline)
  const [error, setError] = useState<Notice>('')
  const [busy, setBusy] = useState(false)
  async function submit() {
    if (busy || !title.trim() || !platforms.length) return
    if (!raw && outline && !complete(outline.steps)) {
      setError(msg('error.steps'))
      return
    }
    setBusy(true)
    try {
      const fields = {
        title: title.trim(),
        summary: summary.trim(),
        category: category.trim(),
        rules,
        tags: appendTags(tags, tagInput),
        ...(item &&
        !item.platforms.length &&
        platforms.length === platformOptions.length
          ? {}
          : { platforms }),
        body,
      }
      if (draft) {
        draft.apply(fields)
        return
      }
      const folder = targetFolder(target, jira)
      const file = await store.save(
        folder,
        {
          ...fields,
          ...(regression && !fixedIssue ? { jiraId: jira } : {}),
        },
        item,
        copy,
      )
      close(
        msg('notice.saved', {
          action: msg(
            copy ? 'editor.linked' : moving ? 'editor.moved' : 'common.saved',
          ),
          path: folder + '/' + file.slice(0, -3),
        }),
        moving || copy,
      )
    } catch (e) {
      setError(errorNotice(e, 'error.save'))
      setBusy(false)
    }
  }
  const heading = draft
    ? t('editor.editDraft')
    : copy
      ? t('case.promote')
      : item
        ? t('case.edit')
        : t('nav.new')
  const saveLabel = draft
    ? t('editor.apply')
    : copy
      ? t('editor.createRegression')
      : moving
        ? t('editor.saveMove')
        : t('editor.save')
  const parsed = raw ? parseSteps(body) : outline

  return (
    <form
      className="case-editor"
      onChange={() => {
        if (error) setError('')
      }}
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
      onKeyDown={(e) => {
        if (
          (e.ctrlKey || e.metaKey) &&
          e.key.toLowerCase() === 's' &&
          !e.nativeEvent.isComposing
        ) {
          e.preventDefault()
          e.stopPropagation()
          if (!e.repeat && !busy) e.currentTarget.requestSubmit()
        }
      }}
    >
      <header className="editor-toolbar">
        <div>
          <h1>{heading}</h1>
          {item && <small title={item.path}>{item.path.slice(0, -3)}</small>}
        </div>
        <div className="editor-actions">
          <Button disabled={busy} onClick={() => close()}>
            {t('common.cancel')}
          </Button>
          <Button
            type="submit"
            variant="primary"
            icon={<IconSaveOutlineRegular />}
            title={saveLabel + ' (Ctrl / ⌘ + S)'}
            aria-keyshortcuts="Control+S Meta+S"
            disabled={busy || !platforms.length || !title.trim()}
          >
            {busy ? t('common.saving') : saveLabel}
          </Button>
        </div>
        {error && <div role="alert">{t.message(error)}</div>}
      </header>
      <section
        className="editor-section editor-basics"
        aria-label={t('editor.basics')}
      >
        <h2>
          <IconListPenOutlineRegular size={19} />
          {t('editor.basics')}
        </h2>
        <div className="editor-platforms">
          <span>
            {t('case.platform')}
            <i aria-hidden="true">*</i>
          </span>
          <PlatformPicker
            value={platforms}
            onChange={setPlatforms}
            disabled={busy}
          />
        </div>
        {!draft && (
          <CaseDestination
            target={target}
            folders={folders}
            change={setTarget}
            locked={copy}
            busy={busy}
          >
            <label>
              <span>
                JIRA
                {regression && !fixedIssue && (
                  <small>{t('common.optional')}</small>
                )}
                {!regression && !fixedIssue && <i aria-hidden="true">*</i>}
              </span>
              <Input
                className="editor-input"
                required={!regression}
                disabled={!!fixedIssue}
                placeholder={t('editor.ticketHint')}
                value={jira}
                onChange={(e) => setJira(e.target.value.trim().toUpperCase())}
              />
            </label>
            {copy && <p>{t('editor.promoteHint')}</p>}
            {moving && <p role="status">{t('editor.moveHint')}</p>}
          </CaseDestination>
        )}
        <label>
          <span>
            {t('case.title')}
            <i aria-hidden="true">*</i>
          </span>
          <Input
            className="editor-input"
            required
            placeholder={t('editor.titleHint')}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label>
          <span>{t('case.summary')}</span>
          <textarea
            rows={2}
            placeholder={t('editor.summaryHint')}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
          />
        </label>
        <ChoiceInput
          label={t('case.category')}
          placeholder={t('editor.categoryHint')}
          options={options.categoryOptions}
          value={category}
          onChange={setCategory}
          disabled={busy}
        />
        <ChoiceInput
          label={t('case.tags')}
          placeholder={t('editor.tagsHint')}
          options={options.tagOptions}
          value={tagInput}
          onChange={setTagInput}
          tags={{ values: tags, onChange: setTags }}
          disabled={busy}
        />
        <RulePicker
          label={t('editor.defaultRules')}
          value={rules}
          onChange={setRules}
        />
      </section>
      <section
        className="editor-section editor-content"
        aria-label={t('editor.content')}
      >
        <header className="editor-body-title">
          <h2>
            <IconChecklistOutlineRegular size={19} />
            {t('editor.content')}
          </h2>
          {!draft && (
            <Button
              variant="outline"
              size="sm"
              icon={
                raw ? <IconListPenOutlineRegular /> : <IconCodeOutlineRegular />
              }
              disabled={!parsed}
              onClick={() => {
                setOutline(parsed)
                setRaw(!raw)
              }}
            >
              {raw ? t('editor.form') : t('editor.markdown')}
            </Button>
          )}
        </header>
        {!raw && outline ? (
          <StepEditor
            outline={outline}
            update={(next) => {
              setOutline(next)
              setBody(formatSteps(next))
            }}
          />
        ) : (
          <>
            {!parsed && <p className="editor-hint">{t('editor.preserved')}</p>}
            <textarea
              aria-label={t('editor.body')}
              className="editor-source"
              rows={18}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </>
        )}
      </section>
    </form>
  )
}
