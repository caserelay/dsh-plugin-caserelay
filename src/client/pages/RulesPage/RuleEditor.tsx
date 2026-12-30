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
  const [title, setTitle] = useState(item?.title ?? '')
  const [body, setBody] = useState(item?.body ?? '')
  const [preview, setPreview] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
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
      setError(e instanceof Error ? e.message : '更新业务规则失败。')
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      className="caserelay-rule-editor caserelay-panel"
      title={item ? '编辑规则 · ' + item.key : '新建规则'}
      closeLabel="关闭"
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
              删除规则
            </Button>
          )}
          <Button
            disabled={busy}
            onClick={() => (removing ? setRemoving(false) : close())}
          >
            {removing ? '取消' : '关闭'}
          </Button>

          <Button
            variant="primary"
            disabled={busy || (!removing && !canSave)}
            onClick={() => void submit()}
          >
            {removing ? '确认删除' : '保存规则'}
          </Button>
        </>
      }
    >
      <div className="rule-form">
        {removing ? (
          <p>确定删除「{item?.title}」？历史任务仍保留执行时的规则快照。</p>
        ) : (
          <>
            <div className="rule-tools">
              <span>
                {moving
                  ? '换组后自动重新编号，并更新引用它的用例。'
                  : '组内自动编号，规则可在用例和执行时选择。'}
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPreview(!preview)}
              >
                {preview ? '编辑 Markdown' : '预览规则'}
              </Button>
            </div>
            {preview ? (
              <section>
                <h3>{title || '未填写标题'}</h3>
                <CaseMarkdown text={body || '未填写规则正文'} />
              </section>
            ) : (
              <>
                <ChoiceInput
                  label="规则分组"
                  value={group}
                  onChange={setGroup}
                  options={groups.map((id) => ({ id, label: id }))}
                  placeholder="选择或输入分组，如 pricing"
                  disabled={busy}
                />
                {group && !validGroup(group) && (
                  <small role="alert">
                    请用小写字母、数字或中文，可用短横线分隔。请避开系统保留名。
                  </small>
                )}
                <label>
                  规则标题
                  <Input
                    placeholder="例如，订单金额换算"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </label>
                <label>
                  规则正文 · Markdown
                  <textarea
                    rows={11}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="填写计算方式、适用条件和判定标准。请勿填写凭据或敏感信息。"
                  />
                </label>
              </>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </Modal>
  )
}
