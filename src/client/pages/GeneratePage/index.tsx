import {
  Button,
  Input,
  Checkbox,
  StateDot,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { CaseDestination } from '@/client/components/CaseDestination'
import { initialTarget } from '@/client/utils/caseTarget'
import { DraftReview } from '@/client/pages/GeneratePage/DraftReview'
import { useGeneration } from '@/client/pages/GeneratePage/useGeneration'
import { ticket } from '@/client/dsh/generation'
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
  const [target, setTarget] = useState(() => initialTarget())
  const regression = target.stage === 'regression'
  const [jira, setJira] = useState('')
  const [text, setText] = useState('')
  const [readIssue, setReadIssue] = useState(false)
  const [importing, setImporting] = useState(false)
  const [fileError, setFileError] = useState('')
  const { generate, status, error, stop, proposal, reset } = useGeneration(
    session,
    store,
  )
  const busy = !!status || importing
  const issue = ticket(jira)
  async function append(file: File) {
    setFileError('')
    setImporting(true)
    try {
      if (!/\.(md|txt|markdown)$/i.test(file.name) || file.size > 256 * 1024)
        throw new Error('请选择 256 KiB 以内的 Markdown 或 TXT 文件。')
      const value = new TextDecoder('utf-8', { fatal: true }).decode(
        await file.arrayBuffer(),
      )
      if (!value.trim() || value.includes('\0'))
        throw new Error('没有可读取的需求正文。')
      setText((old) => [old, value].filter(Boolean).join('\n\n'))
    } catch (e) {
      setFileError(
        e instanceof TypeError
          ? '请使用 UTF-8 编码的文本文件。'
          : e instanceof Error
            ? e.message
            : '导入失败。',
      )
    } finally {
      setImporting(false)
    }
  }
  return (
    <section className="generate-page">
      <header>
        <h2>AI 生成用例{proposal && ' · ' + proposal.folder}</h2>
        <Button size="sm" onClick={back}>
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
          onSubmit={(e) => {
            e.preventDefault()
            void generate(jira, text, !!jira.trim() && readIssue, target)
          }}
        >
          <CaseDestination
            target={target}
            change={setTarget}
            folders={folders}
            busy={busy}
          />
          <label>
            Jira 编号或链接{regression && '（选填）'}
            <Input
              required={!regression || !text.trim()}
              disabled={busy}
              placeholder="DEMO-123 或 Jira 工单链接"
              value={jira}
              onChange={(e) => setJira(e.target.value)}
            />
          </label>
          <label>
            需求正文或 PRD
            <textarea
              rows={9}
              disabled={busy}
              value={text}
              placeholder="粘贴工单描述、验收标准或 PRD，也可以导入文件。"
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <footer>
            <label className="import-file">
              导入 PRD
              <input
                type="file"
                disabled={busy}
                accept=".md,.markdown,.txt"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) void append(file)
                }}
              />
            </label>
            {!jira && !text && (
              <Button
                type="button"
                disabled={busy}
                onClick={() => {
                  setJira('DEMO-123')
                  setText(
                    'TodoMVC 编辑待办。双击已有待办进入编辑，修改标题后按 Enter 保存新标题，按 Escape 则保留原标题。两种操作均不改变完成状态和剩余计数。',
                  )
                }}
              >
                填入 TodoMVC 示例
              </Button>
            )}
          </footer>
          {fileError && <p role="alert">{fileError}</p>}
          {text.trim() && jira.trim() && (
            <Checkbox
              label="同时读取 Jira 工单"
              checked={readIssue}
              disabled={busy}
              onChange={setReadIssue}
            />
          )}
          <p>
            {regression && !jira.trim() && !text.trim()
              ? '请提供需求正文或 PRD。'
              : !text.trim() || readIssue
                ? issue?.url
                  ? 'Agent 将通过 Ego Lite 独立空间只读访问工单。'
                  : '需要当前会话可通过 Jira 集成读取工单，也可以粘贴正文。'
                : '仅使用提供的正文和已有用例。'}
            需求和目标目录的已有用例将发送到当前 DSH 会话。
          </p>
          {error && <p role="alert">{error}</p>}
          <footer>
            <Button
              type="submit"
              variant="primary"
              disabled={busy || (!jira.trim() && (!regression || !text.trim()))}
            >
              生成草稿
            </Button>
            {status && (
              <span role="status">
                <StateDot state="ongoing" /> {status}
              </span>
            )}
            {stop && (
              <Button type="button" onClick={stop}>
                停止等待
              </Button>
            )}
          </footer>
        </form>
      )}
    </section>
  )
}
