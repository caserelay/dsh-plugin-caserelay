import { CaseMarkdown } from '@/client/components/CaseMarkdown'
import { RulePreview } from '@/client/components/RulePreview'
import { RunOptions } from '@/client/components/RunOptions'
import { CaseReferences } from '@/client/components/CaseReferences'
import { CaseReports } from '@/client/components/CaseReports'
import { stageLabels, stageOf } from '@/client/utils/caseFilters'
import {
  Button,
  Tag,
  IconChevronLeftOutlineRegular,
  IconEditOutlineRegular,
  IconFolderOpenOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { reportsForCase } from '@/shared/reports'
import { complete, parseSteps } from '@/shared/steps'
import { selectedEnvironment, targets } from '@/client/dsh/acceptance'
import { CaseExecution } from '@/client/components/CaseExecution'
import type { CaseDetailPageProps } from '@/types/ui/cases'

const noSubscription = () => () => {}

export function CaseDetailPage({
  item,
  project,
  session,
  queue,
  back,
  backLabel,
  edit,
  promote,
  related,
  open,
}: CaseDetailPageProps) {
  const outline = parseSteps(item.body)
  const tags = [...new Set(item.tags)]
  const stage = stageOf(item.path)
  const folder = item.path.split('/').slice(1, -1)
  const options = targets(item, project)
  const platforms = item.platforms.length ? item.platforms : ['pc', 'mb']
  const [selected, choose] = useState('')
  const env = selectedEnvironment(options, selected)
  const name = env?.name ?? ''
  const [platform, setPlatform] = useState(platforms[0])
  const snapshot = useSyncExternalStore(
    queue?.subscribe ?? noSubscription,
    () => queue?.snapshot(),
  )
  const reports = snapshot?.reports
  const history = useMemo(
    () => (reports ? reportsForCase(reports, item.path) : []),
    [reports, item.path],
  )
  const [expanded, setExpanded] = useState<string>()
  const historySection = useRef<HTMLElement>(null)
  function showLatest() {
    setExpanded(history[0].id)
    requestAnimationFrame(() => {
      historySection.current?.focus({ preventScroll: true })
      historySection.current?.scrollIntoView({ block: 'start' })
    })
  }
  return (
    <section className="case-detail">
      <header className="detail-toolbar">
        <Button
          className="detail-back"
          size="sm"
          icon={<IconChevronLeftOutlineRegular />}
          onClick={back}
        >
          {backLabel}
        </Button>
        <div className="detail-breadcrumb">
          <span aria-hidden="true">/</span>
          <span>{stageLabels[stage]}</span>
          <span aria-hidden="true">/</span>
          <CaseReferences item={item} />
        </div>
        <div className="detail-actions">
          {session && history.length > 0 && (
            <Button size="sm" variant="outline" onClick={showLatest}>
              查看最新报告
            </Button>
          )}
          {stage === 'jira' && (
            <Button size="sm" variant="outline" onClick={promote}>
              转为回归
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            icon={<IconEditOutlineRegular />}
            onClick={edit}
          >
            编辑用例
          </Button>
        </div>
      </header>
      <h1>{item.title}</h1>
      {item.summary && <p className="detail-summary">{item.summary}</p>}
      <div className="detail-meta">
        <span className="detail-folder" title={item.path}>
          <IconFolderOpenOutlineRegular size={14} />
          {stage === 'regression' ? folder.join(' / ') : item.category}
        </span>
        {stage === 'regression' && item.category !== folder[0] && (
          <Tag>{item.category}</Tag>
        )}
        {tags.map((tag) => (
          <Tag key={tag} tone="info">
            {tag}
          </Tag>
        ))}
        {item.createdAt && (
          <span>
            创建于 <time dateTime={item.createdAt}>{item.createdAt}</time>
          </span>
        )}
      </div>
      {!!related.length && (
        <div className="detail-related">
          <span>关联用例</span>
          {related.map((other) => (
            <Button
              key={other.path}
              size="sm"
              title={other.path}
              onClick={() => open(other.path)}
            >
              {stageLabels[stageOf(other.path)]} ·{' '}
              {other.path.split('/').pop()?.slice(0, -3)} {other.title}
            </Button>
          ))}
        </div>
      )}
      {item.rule && <RulePreview rule={item.rule} />}
      <section className="detail-run" aria-label="执行验收">
        <h2>执行验收</h2>
        {item.ruleError ? (
          <p role="alert">{item.ruleError}</p>
        ) : !outline || !complete(outline.steps) ? (
          <p>请先补全一一对应的操作步骤和预期结果。</p>
        ) : !session || !queue ? (
          <p>请打开会话后执行。</p>
        ) : (
          <RunOptions
            environments={options}
            environment={name}
            choose={choose}
            platforms={platforms}
            platform={platform}
            setPlatform={setPlatform}
          >
            <div className="detail-target">
              <span>执行地址</span>
              {env ? (
                <code>{env.origin}</code>
              ) : (
                <span>{options.length ? '请先选择环境' : '—'}</span>
              )}
            </div>
            <CaseExecution
              queue={queue}
              session={session}
              task={
                env && {
                  path: item.path,
                  ...(item.rule && { rule: item.rule }),
                  version: item.version,
                  environment: env,
                  platform,
                  count: outline.steps.length,
                  title: item.title,
                  expected: outline.steps.map((s) => s.expected),
                  actions: outline.steps.map((step) => step.action),
                }
              }
            />
          </RunOptions>
        )}
      </section>
      <div className="detail-body">
        {outline ? (
          <>
            {outline.intro.trim() && <CaseMarkdown text={outline.intro} />}
            {outline.sections.map(({ heading, content }) => {
              if (heading === '预期结果' || !content.trim()) return null
              return (
                <section
                  key={heading}
                  className={
                    heading === '操作步骤' ? 'detail-steps' : 'detail-note'
                  }
                >
                  <h2>
                    {heading}
                    {heading === '操作步骤' && (
                      <span>共 {outline.steps.length} 步</span>
                    )}
                  </h2>
                  {heading === '操作步骤' ? (
                    outline.steps.map(({ action, expected }, i) => (
                      <div className="step-card" key={i}>
                        <Tag tone="info">第 {i + 1} 步</Tag>
                        <CaseMarkdown text={action} />
                        <b>预期结果</b>
                        <CaseMarkdown text={expected} />
                      </div>
                    ))
                  ) : (
                    <div>
                      <CaseMarkdown text={content.trim()} />
                    </div>
                  )}
                </section>
              )
            })}
          </>
        ) : (
          <CaseMarkdown text={item.body} />
        )}
      </div>
      <section
        className="detail-reports"
        ref={historySection}
        tabIndex={-1}
        aria-label="关联测试报告"
      >
        <h2>
          关联测试报告
          {history.length > 0 && <span>共 {history.length} 份</span>}
        </h2>
        {!session || !snapshot ? (
          <p>请打开项目会话后查看报告。</p>
        ) : history.length ? (
          <CaseReports
            reports={history}
            session={session}
            expanded={expanded}
            toggle={setExpanded}
          />
        ) : (
          <p role="status">
            {snapshot.loading
              ? '正在读取报告…'
              : snapshot.error
                ? '报告可能未完整加载，请在任务中心点击「刷新任务」。'
                : '暂无关联报告，执行用例后会自动显示。'}
          </p>
        )}
      </section>
    </section>
  )
}
