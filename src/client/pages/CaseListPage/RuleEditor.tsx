import { Button, Input, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { CaseMarkdown } from '@/client/components/CaseMarkdown'
import { ruleFolder, rulePath, sameRule } from '@/shared/rules'
import type { CaseItem, CaseStore } from '@/types/cases'

export function RuleEditor({
  item,
  save,
  close,
}: {
  item: CaseItem
  save: CaseStore['saveRule']
  close: () => void
}) {
  const [title, setTitle] = useState(item.rule?.title ?? '')
  const [body, setBody] = useState(item.rule?.body ?? '')
  const [preview, setPreview] = useState(!!item.rule)
  const [removing, setRemoving] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const folder = ruleFolder(item.path)
  const path = rulePath(folder)
  const draft = { title: title.trim(), body: body.trim() }
  const canSave = draft.title && draft.body && !sameRule(item.rule, draft)
  async function submit() {
    if (busy || (!removing && !canSave)) return
    setError('')
    setBusy(true)
    try {
      await save(item, removing ? null : draft)
      close()
    } catch (e) {
      setError(e instanceof Error ? e.message : '更新业务规则失败。')
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      className="caserelay-rule-editor"
      title={'业务规则 · ' + folder.split('/').slice(1).join(' / ')}
      closeLabel="关闭"
      onClose={() => {
        if (!busy) close()
      }}
      footer={
        <>
          {item.rule && !removing && (
            <Button
              className="clear-rule"
              disabled={busy}
              onClick={() => setRemoving(true)}
            >
              清空规则
            </Button>
          )}
          <Button
            disabled={busy}
            onClick={() => (removing ? setRemoving(false) : close())}
          >
            {removing ? '取消' : '关闭'}
          </Button>
          {!item.ruleError && (
            <Button
              variant="primary"
              disabled={busy || (!removing && !canSave)}
              onClick={() => void submit()}
            >
              {removing ? '确认清空' : '保存规则'}
            </Button>
          )}
        </>
      }
    >
      <div className="rule-form">
        <code>{path}</code>
        {item.ruleError ? (
          <p role="alert">{item.ruleError}。请检查文件后重新读取项目。</p>
        ) : removing ? (
          <p>
            清空将删除这份规则文件。该组用例下次执行时不再携带此规则，已提交的任务保留原规则。
          </p>
        ) : (
          <>
            <div className="rule-tools">
              <span>本组用例共用，随文档站发布。</span>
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
