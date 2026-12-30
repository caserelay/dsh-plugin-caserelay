import {
  Button,
  Checkbox,
  IconChevronLeftOutlineRegular,
  IconInfoOutlineRegular,
  IconSparkleRegular,
  Input,
  SegmentedControl,
  StateDot,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useId, useState } from 'react'
import { CaseFolders } from '@/client/components/CaseDestination'
import { FieldHelp, FieldLabel } from '@/client/components/FieldHelp'
import { PlatformPicker } from '@/client/components/PlatformPicker'
import { stageLabels } from '@/client/utils/caseFilters'
import { initialTarget } from '@/client/utils/caseTarget'
import { DraftReview } from '@/client/pages/GeneratePage/DraftReview'
import { useGeneration } from '@/client/pages/GeneratePage/useGeneration'
import { ticket } from '@/client/dsh/generation'
import { Attachments } from './Attachments'
import { materialJira, type MaterialFile } from './material'
import type { GeneratePageProps } from '@/types/ui/generation'

export function GeneratePage({
  options,
  session,
  folders,
  store,
  saved,
  plan,
  back,
}: GeneratePageProps) {
  const [platforms, setPlatforms] = useState<string[]>(['pc'])
  const [target, setTarget] = useState(() => initialTarget())
  const regression = target.stage === 'regression'
  const [jiraInput, setJira] = useState<string>()
  const [attachments, setAttachments] = useState<MaterialFile[]>([])
  const [checking, setChecking] = useState(false)
  const suggested =
    !regression && jiraInput === undefined
      ? materialJira(attachments)
      : undefined
  const jira = jiraInput ?? suggested ?? ''
  const [text, setText] = useState('')
  const [readIssue, setReadIssue] = useState(false)
  const stageId = useId()
  const tabId = stageId + '-' + target.stage
  const jiraId = useId()
  const hintId = useId()
  const materialId = useId()
  const { generate, status, error, stop, proposal, reset } = useGeneration(
    session,
    store,
  )
  const busy = !!status || checking
  const hasJira = !!jira.trim()
  const hasText = !!text.trim()
  const hasMaterial = hasText || attachments.length > 0
  const issue = hasJira ? ticket(jira) : undefined
  const canGenerate =
    platforms.length > 0 &&
    (hasJira ? !!issue : regression) &&
    (hasMaterial || !!issue?.url)

  function generationHint() {
    if (suggested) return '已从附件识别 Jira 编号，请核对归档位置。'
    if (!hasJira) return regression ? '' : '需求验收按 Jira 编号归档。'
    if (!issue) return '请输入有效编号或包含 /browse/工单编号 的完整链接。'
    if (issue.url) {
      if (hasMaterial && !readIssue) return '仅使用提供的材料和已有用例。'
      return '生成时通过 Ego Lite 独立空间只读访问工单。'
    }
    const purpose = regression ? '编号仅用于关联新用例' : '编号仅用于归档'
    return (
      purpose +
      (hasMaterial ? '，不会读取 Jira。' : '，请填写需求说明或添加附件。')
    )
  }

  const hint = generationHint()

  function changeAttachments(next: MaterialFile[]) {
    // 已手填的工单优先，移除最后一个附件后，清空自动识别的编号。
    if (
      !attachments.length &&
      (hasText || regression) &&
      jiraInput === undefined
    )
      setJira('')
    if (!next.length) {
      if (!jiraInput) setJira(undefined)
      if (!hasText) setReadIssue(false)
    }
    setAttachments(next)
  }

  return (
    <section className="generate-page">
      <header>
        <h2>AI 生成用例{proposal && ' · ' + proposal.folder}</h2>
        <Button
          size="sm"
          icon={<IconChevronLeftOutlineRegular />}
          onClick={back}
        >
          返回用例列表
        </Button>
      </header>
      {proposal ? (
        <DraftReview
          options={options}
          proposal={proposal}
          store={store}
          saved={saved}
          plan={plan}
          reset={reset}
        />
      ) : (
        <form
          className="generation-form"
          onSubmit={(e) => {
            e.preventDefault()
            if (!busy && canGenerate)
              void generate(
                jira,
                { text, files: attachments.map(({ file }) => file) },
                readIssue,
                target,
                platforms,
              )
          }}
        >
          <div className="generation-row">
            <FieldLabel
              heading="适用平台"
              description="选择要覆盖的平台，至少选一项。两端都选时，通用场景共用一条用例，操作不同的场景分端生成。"
            />
            <PlatformPicker
              value={platforms}
              onChange={setPlatforms}
              disabled={busy}
            />
          </div>
          <div className="generation-row">
            <FieldLabel
              heading="测试阶段"
              description="需求验收按 Jira 工单保存用例，稳定回归按业务模块和子功能保存用例。"
            />
            <SegmentedControl
              id={stageId}
              label="测试阶段"
              value={target.stage}
              options={[
                { value: 'jira', label: stageLabels.jira },
                { value: 'regression', label: stageLabels.regression },
              ]}
              disabled={busy}
              onChange={(stage) => setTarget({ ...target, stage })}
            />
          </div>
          <div role="tabpanel" id={tabId + '-panel'} aria-labelledby={tabId}>
            {regression && (
              <CaseFolders
                target={target}
                change={setTarget}
                folders={folders}
                busy={busy}
              />
            )}
            <div className="generation-row">
              <FieldLabel
                htmlFor={jiraId}
                heading="Jira 工单"
                description={
                  regression
                    ? '选填。新用例会关联该工单。只提供完整链接时，Agent 会读取工单。有正文或附件时，可选择是否同时读取。'
                    : '填写编号可确定用例目录。只提供完整链接时，Agent 会读取工单。有正文或附件时，可选择是否同时读取工单。'
                }
              />
              <div>
                <Input
                  id={jiraId}
                  className="jira-input"
                  aria-describedby={hint ? hintId : undefined}
                  aria-invalid={hasJira && !issue}
                  required={!regression || !hasMaterial}
                  disabled={busy}
                  placeholder={
                    regression
                      ? '选填，输入 Jira 编号或工单链接'
                      : '输入 Jira 编号（如 DEMO-1234）或工单链接'
                  }
                  value={jira}
                  onChange={(e) => {
                    setJira(
                      e.target.value || (attachments.length ? '' : undefined),
                    )
                    setReadIssue(false)
                  }}
                />
                {hint && (
                  <div className="generation-source">
                    {hasMaterial && issue?.url && (
                      <div className="generation-toggle">
                        <Checkbox
                          label="同时读取 Jira 工单"
                          checked={readIssue}
                          disabled={busy}
                          onChange={setReadIssue}
                        />
                        <FieldHelp
                          heading="同时读取 Jira 工单"
                          description="勾选后，Agent 会结合工单、正文和附件生成草稿。取消勾选后，链接仅用于关联工单。"
                        />
                      </div>
                    )}
                    <span id={hintId} className="generation-hint" role="status">
                      {hint}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="generation-row">
            <FieldLabel
              htmlFor={materialId}
              heading="需求说明"
              description="写明变更范围、操作场景和预期结果，也可直接附上测试清单。点击「生成草稿」时，附件会随正文发送到当前 DSH 会话。"
            />
            <div className="material-editor">
              <textarea
                id={materialId}
                rows={8}
                disabled={busy}
                value={text}
                placeholder={
                  attachments.length
                    ? '可补充需要重点验证的场景或预期结果。'
                    : '粘贴需求说明、PRD 或测试要点，也可以直接添加附件。'
                }
                onChange={(e) => {
                  setText(e.target.value)
                  if (!e.target.value.trim() && !attachments.length)
                    setReadIssue(false)
                }}
              />
              <Attachments
                items={attachments}
                change={changeAttachments}
                busy={busy}
                setChecking={setChecking}
              >
                {!hasJira && !hasMaterial && (
                  <Button
                    size="sm"
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setJira('DEMO-1234')
                      setText(
                        '# TodoMVC 编辑待办\n\n## 变更范围\n双击待办标题进入编辑，支持保存和取消。\n\n## 测试要点\n- 修改标题后按 Enter，显示新标题。\n- 修改标题后按 Escape，保留原标题。\n- 两种操作均不改变完成状态和剩余计数。',
                      )
                    }}
                  >
                    填入 TodoMVC 示例
                  </Button>
                )}
              </Attachments>
            </div>
          </div>
          {error && <p role="alert">{error}</p>}
          <footer>
            {status ? (
              <span role="status">
                <StateDot state="ongoing" /> {status}
              </span>
            ) : (
              <span className="generation-notice">
                <IconInfoOutlineRegular size={16} />
                AI 会参考目标目录下的已有用例，避免重复生成。
              </span>
            )}
            {stop && (
              <Button type="button" onClick={stop}>
                停止等待
              </Button>
            )}
            <Button
              type="submit"
              variant="primary"
              icon={<IconSparkleRegular />}
              disabled={busy || !canGenerate}
            >
              生成草稿
            </Button>
          </footer>
        </form>
      )}
    </section>
  )
}
