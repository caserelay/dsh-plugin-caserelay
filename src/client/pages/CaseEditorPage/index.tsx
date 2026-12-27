import { Button, Input, Checkbox } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { CaseDestination } from '@/client/components/CaseDestination'
import { initialTarget, targetFolder } from '@/client/utils/caseTarget'
import { platformOptions } from '@/shared/cases'
import { StepEditor } from '@/client/pages/CaseEditorPage/StepEditor'
import { blankBody, parseSteps, formatSteps, complete } from '@/shared/steps'
import type { CaseEditorPageProps } from '@/types/ui/cases'

export function CaseEditorPage({
  item,
  folders = [],
  copy = false,
  store,
  draft,
  close,
}: CaseEditorPageProps) {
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
  const [tags, setTags] = useState(initial?.tags.join('，') || '')
  const [platforms, setPlatforms] = useState<string[]>(() =>
    initial
      ? initial.platforms?.length
        ? initial.platforms
        : [...platformOptions]
      : ['pc'],
  )
  const [body, setBody] = useState(initial?.body ?? blankBody)
  const [outline, setOutline] = useState(() => parseSteps(body))
  const [raw, setRaw] = useState(!outline)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit() {
    if (busy) return
    if (!platforms.length) {
      setError('请至少选择一个适用平台。')
      return
    }
    if (!raw && outline && !complete(outline.steps)) {
      setError('请补全每一步操作和预期结果。')
      return
    }
    setBusy(true)
    try {
      const values =
        item && tags === item.tags.join('，')
          ? item.tags
          : [
              ...new Set(
                tags
                  .split(/[,，]/)
                  .map((t) => t.trim())
                  .filter(Boolean),
              ),
            ]
      const fields = {
        title: title.trim(),
        summary: summary.trim(),
        category: category.trim(),
        tags: values,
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
        (copy ? '已创建关联回归用例 ' : moving ? '已迁移到 ' : '已保存 ') +
          folder +
          '/' +
          file.slice(0, -3) +
          '。',
        moving || copy,
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败。')
      setBusy(false)
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <h2>
        {draft
          ? '编辑草稿'
          : copy
            ? '转为回归'
            : item
              ? '编辑用例'
              : '新建用例'}
      </h2>
      {!draft && (
        <>
          {item && <p>{item.path.slice(0, -3)}</p>}
          <CaseDestination
            target={target}
            folders={folders}
            change={setTarget}
            locked={copy}
            busy={busy}
          />
          <label>
            Jira 编号{regression && !fixedIssue && '（选填）'}
            <Input
              required={!regression}
              disabled={!!fixedIssue}
              placeholder="DEMO-123"
              value={jira}
              onChange={(e) => setJira(e.target.value.trim().toUpperCase())}
            />
          </label>
          {copy && (
            <p>保存后创建关联的稳定回归用例，原需求验收用例保持不变。</p>
          )}
          {moving && (
            <p role="status">
              保存后会移动原用例并更新用例关联。目标目录有重号时会分配新编号。历史报告保留原编号，引用原编号的自动化脚本需同步调整。
            </p>
          )}
        </>
      )}
      <label>
        标题
        <Input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label>
        摘要
        <Input value={summary} onChange={(e) => setSummary(e.target.value)} />
      </label>
      <label>
        分类
        <Input value={category} onChange={(e) => setCategory(e.target.value)} />
      </label>
      <label>
        标签（逗号分隔）
        <Input value={tags} onChange={(e) => setTags(e.target.value)} />
      </label>
      <div className="batch-tools" role="group" aria-label="适用平台">
        <b>适用平台</b>
        {platformOptions.map((p) => (
          <Checkbox
            key={p}
            label={p === 'pc' ? '电脑端' : '移动端'}
            checked={platforms.includes(p)}
            onChange={(v) =>
              setPlatforms((old) =>
                v ? [...old, p] : old.filter((x) => x !== p),
              )
            }
          />
        ))}
        {!platforms.length && (
          <span role="alert">请至少选择一个适用平台。</span>
        )}
      </div>
      <div className="row">
        <h2>用例内容</h2>
        {!draft && (
          <Button
            size="sm"
            type="button"
            disabled={raw && !parseSteps(body)}
            onClick={() => {
              setOutline(parseSteps(body))
              setRaw(!raw)
            }}
          >
            {raw ? '切换到表单' : '编辑原文'}
          </Button>
        )}
      </div>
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
          {!parseSteps(body) && (
            <p>
              已保留原文。操作步骤与预期结果分别使用从 1
              开始、逐行对应的编号列表后，可切换到表单。
            </p>
          )}
          <label>
            用例正文
            <textarea
              rows={14}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </label>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <footer>
        <Button
          type="submit"
          variant="primary"
          disabled={busy || !platforms.length || !title.trim()}
        >
          {draft
            ? '应用修改'
            : copy
              ? '创建回归用例'
              : moving
                ? '保存并迁移'
                : '保存用例'}
        </Button>
        <Button type="button" disabled={busy} onClick={() => close()}>
          取消
        </Button>
      </footer>
    </form>
  )
}
