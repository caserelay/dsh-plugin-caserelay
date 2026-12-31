import { useTranslation } from '@/client/i18n'
import {
  Button,
  Checkbox,
  IconInfoOutlineRegular,
  IconListPenOutlineRegular,
  IconSparkleRegular,
  Input,
  SegmentedControl,
  StateDot,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useId, useState } from 'react'
import { CaseFolders } from '@/client/components/CaseDestination'
import { FieldHelp, FieldLabel } from '@/client/components/FieldHelp'
import { PlatformPicker } from '@/client/components/PlatformPicker'
import { initialTarget } from '@/client/utils/caseTarget'
import { DraftReview } from '@/client/pages/GeneratePage/DraftReview'
import { useGeneration } from '@/client/pages/GeneratePage/useGeneration'
import { ticket } from '@/client/dsh/generation'
import { platformOptions } from '@/shared/cases'
import { GenerationProgress } from './GenerationProgress'
import { GenerationHeader } from './GenerationHeader'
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
  const t = useTranslation()
  const [platforms, setPlatforms] = useState<string[]>(() => [
    ...platformOptions,
  ])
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
  const { generate, progress, error, stop, proposal, reset, patch } =
    useGeneration(session, store)
  const busy = !!progress || checking
  const hasJira = !!jira.trim()
  const hasText = !!text.trim()
  const hasMaterial = hasText || attachments.length > 0
  const issue = hasJira ? ticket(jira) : undefined
  const canGenerate =
    platforms.length > 0 &&
    (hasJira ? !!issue : regression) &&
    (hasMaterial || !!issue?.url)

  function generationHint() {
    if (suggested) return t('generate.detected')
    if (!hasJira) return regression ? '' : t('generate.folder')
    if (!issue) return t('generate.link')
    if (issue.url) {
      if (hasMaterial && !readIssue) return t('generate.source')
      return t('generate.readOnly')
    }
    const purpose = regression ? t('generate.linkOnly') : t('generate.fileOnly')
    return (
      purpose + (hasMaterial ? t('generate.noJira') : t('generate.materials'))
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
      {!proposal && <GenerationHeader back={back} />}
      {proposal ? (
        <DraftReview
          options={options}
          proposal={proposal}
          back={back}
          store={store}
          saved={saved}
          plan={plan}
          reset={reset}
          update={patch}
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
              heading={t('case.platform')}
              description={t('generate.platformHelp')}
            />
            <PlatformPicker
              value={platforms}
              onChange={setPlatforms}
              disabled={busy}
            />
          </div>
          <div className="generation-row">
            <FieldLabel
              heading={t('case.stage')}
              description={t('generate.stageHelp')}
            />
            <SegmentedControl
              id={stageId}
              label={t('case.stage')}
              value={target.stage}
              options={[
                { value: 'jira', label: t('stage.jira') },
                {
                  value: 'regression',
                  label: t('stage.regression'),
                },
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
                heading={t('generate.jira')}
                description={
                  regression
                    ? t('generate.regressionHelp')
                    : t('generate.jiraHelp')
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
                      ? t('generate.optionalLink')
                      : t('generate.jiraPlaceholder')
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
                          label={t('generate.include')}
                          checked={readIssue}
                          disabled={busy}
                          onChange={setReadIssue}
                        />
                        <FieldHelp
                          heading={t('generate.include')}
                          description={t('generate.includeHelp')}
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
              heading={t('generate.requirements')}
              description={t('generate.attachmentHelp')}
            />
            <div className="material-editor">
              <textarea
                id={materialId}
                rows={8}
                disabled={busy}
                value={text}
                placeholder={
                  attachments.length
                    ? t('generate.moreHint')
                    : t('generate.inputHint')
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
                    className="material-example"
                    size="sm"
                    type="button"
                    icon={<IconListPenOutlineRegular />}
                    aria-label={t('generate.sample')}
                    title={t('generate.sample')}
                    disabled={busy}
                    onClick={() => {
                      setJira('DEMO-1234')
                      setText(
                        '# TodoMVC 编辑待办\n\n## 变更范围\n双击待办标题进入编辑，支持保存和取消。\n\n## 测试要点\n- 修改标题后按 Enter，显示新标题。\n- 修改标题后按 Escape，保留原标题。\n- 两种操作均不改变完成状态和剩余计数。',
                      )
                    }}
                  >
                    {t('generate.example')}
                  </Button>
                )}
              </Attachments>
            </div>
          </div>
          {error && <p role="alert">{t.message(error)}</p>}
          {progress ? (
            <GenerationProgress progress={progress} stop={stop} />
          ) : (
            <footer>
              {checking ? (
                <span role="status">
                  <StateDot state="ongoing" /> {t('generate.files')}
                </span>
              ) : (
                <span className="generation-notice">
                  <IconInfoOutlineRegular size={16} />
                  {t('generate.duplicates')}
                </span>
              )}
              <Button
                type="submit"
                variant="primary"
                icon={<IconSparkleRegular />}
                disabled={busy || !canGenerate}
              >
                {t('generate.draft')}
              </Button>
            </footer>
          )}
        </form>
      )}
    </section>
  )
}
