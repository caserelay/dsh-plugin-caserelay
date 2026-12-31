import { errorNotice, type Notice } from '@/shared/messages'
import { useTranslation } from '@/client/i18n'
import { Button, Input, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { CaseMarkdown } from '@/client/components/CaseMarkdown'
import { ChoiceInput } from '@/client/components/ChoiceInput'
import { validGroup } from '@/shared/rule-refs'
import { sameRule } from '@/shared/rules'
import type { RuleFile, CaseStore } from '@/types/cases'

export function RuleEditor({
  item,
  groups,
  save,
  close,
}: {
  item?: RuleFile
  groups: string[]
  save: CaseStore['saveRule']
  close: () => void
}) {
  const t = useTranslation()
  const [title, setTitle] = useState(item?.title ?? '')
  const [body, setBody] = useState(item?.body ?? '')
  const [preview, setPreview] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Notice>('')
  const initial = item?.key.split('/')[0] ?? ''
  const [group, setGroup] = useState(initial)
  const moving = !!item && group !== initial
  const draft = { title: title.trim(), body: body.trim() }
  const canSave =
    draft.title &&
    draft.body &&
    validGroup(group) &&
    (moving || !sameRule(item, draft))
  async function submit() {
    if (busy || (!removing && !canSave)) return
    setError('')
    setBusy(true)
    try {
      await save({
        group: removing ? initial : group,
        key: item?.key,
        previous: item?.source ?? null,
        rule: removing ? null : draft,
      })
      close()
    } catch (e) {
      setError(errorNotice(e, 'error.ruleUpdate'))
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      className="caserelay-rule-editor caserelay-panel"
      title={item ? t('rule.edit') + ' ' + item.key : t('rule.new')}
      closeLabel={t('common.close')}
      onClose={() => {
        if (!busy) close()
      }}
      footer={
        <>
          {item && !removing && (
            <Button
              className="clear-rule"
              disabled={busy}
              onClick={() => setRemoving(true)}
            >
              {t('rule.delete')}
            </Button>
          )}
          <Button
            disabled={busy}
            onClick={() => (removing ? setRemoving(false) : close())}
          >
            {removing ? t('common.cancel') : t('common.close')}
          </Button>

          <Button
            variant="primary"
            disabled={busy || (!removing && !canSave)}
            onClick={() => void submit()}
          >
            {removing ? t('delete.confirm') : t('rule.save')}
          </Button>
        </>
      }
    >
      <div className="rule-form">
        {removing ? (
          <p>{t('rule.remove', { title: item?.title })}</p>
        ) : (
          <>
            <div className="rule-tools">
              <span>{moving ? t('rule.moveHint') : t('rule.newHint')}</span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPreview(!preview)}
              >
                {preview ? t('editor.markdown') : t('rule.preview')}
              </Button>
            </div>
            {preview ? (
              <section>
                <h3>{title || t('rule.noTitle')}</h3>
                <CaseMarkdown text={body || t('rule.noBody')} />
              </section>
            ) : (
              <>
                <ChoiceInput
                  label={t('rule.group')}
                  value={group}
                  onChange={setGroup}
                  options={groups.map((id) => ({ id, label: id }))}
                  placeholder={t('rule.groupHint')}
                  disabled={busy}
                />
                {group && !validGroup(group) && (
                  <small role="alert">{t('rule.groupHelp')}</small>
                )}
                <label>
                  {t('rule.title')}
                  <Input
                    placeholder={t('rule.titleHint')}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </label>
                <label>
                  {t('rule.body')}
                  <textarea
                    rows={11}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder={t('rule.bodyHint')}
                  />
                </label>
              </>
            )}
          </>
        )}
        {error && <p role="alert">{t.message(error)}</p>}
      </div>
    </Modal>
  )
}
