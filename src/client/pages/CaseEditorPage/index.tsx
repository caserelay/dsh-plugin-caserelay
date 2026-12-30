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
    if (busy || !title.trim() || !platforms.length) return
    if (!raw && outline && !complete(outline.steps)) {
      setError('请补全每一步操作和预期结果。')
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
  const heading = draft
    ? '编辑草稿'
    : copy
      ? '转为回归'
      : item
        ? '编辑用例'
        : '新建用例'
  const saveLabel = draft
    ? '应用修改'
    : copy
      ? '创建回归用例'
      : moving
        ? '保存并迁移'
        : '保存用例'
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
            取消
          </Button>
          <Button
            type="submit"
            variant="primary"
            icon={<IconSaveOutlineRegular />}
            title={saveLabel + ' (Ctrl / ⌘ + S)'}
            aria-keyshortcuts="Control+S Meta+S"
            disabled={busy || !platforms.length || !title.trim()}
          >
            {busy ? '正在保存…' : saveLabel}
          </Button>
        </div>
        {error && <div role="alert">{error}</div>}
      </header>
      <section className="editor-section editor-basics" aria-label="基本信息">
        <h2>
          <IconListPenOutlineRegular size={19} />
          基本信息
        </h2>
        <div className="editor-platforms">
          <span>
            适用平台<i aria-hidden="true">*</i>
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
                JIRA{regression && !fixedIssue && <small>选填</small>}
                {!regression && !fixedIssue && <i aria-hidden="true">*</i>}
              </span>
              <Input
                className="editor-input"
                required={!regression}
                disabled={!!fixedIssue}
                placeholder="请输入 Jira 编号，例如 DEMO-1234"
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
          </CaseDestination>
        )}
        <label>
          <span>
            标题<i aria-hidden="true">*</i>
          </span>
          <Input
            className="editor-input"
            required
            placeholder="例如，修改待办标题后刷新页面"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label>
          <span>摘要</span>
          <textarea
            rows={2}
            placeholder="简述要验证的行为和预期结果"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
          />
        </label>
        <ChoiceInput
          label="分类"
          placeholder="选择已有分类或输入新分类"
          options={options.categoryOptions}
          value={category}
          onChange={setCategory}
          disabled={busy}
        />
        <ChoiceInput
          label="标签"
          placeholder="选择或输入标签，按回车或逗号添加"
          options={options.tagOptions}
          value={tagInput}
          onChange={setTagInput}
          tags={{ values: tags, onChange: setTags }}
          disabled={busy}
        />
        <RulePicker label="默认规则" value={rules} onChange={setRules} />
      </section>
      <section className="editor-section editor-content" aria-label="用例内容">
        <header className="editor-body-title">
          <h2>
            <IconChecklistOutlineRegular size={19} />
            用例内容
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
              {raw ? '切换到表单' : '编辑 Markdown'}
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
            {!parsed && (
              <p className="editor-hint">
                已保留原文。操作步骤与预期结果分别使用从 1
                开始、逐行对应的编号列表后，可切换到表单。
              </p>
            )}
            <textarea
              aria-label="用例正文"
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
