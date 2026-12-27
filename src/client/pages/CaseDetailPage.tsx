import { CaseMarkdown } from '@/client/components/CaseMarkdown'
import { RunOptions } from '@/client/components/RunOptions'
import { CaseReferences } from '@/client/components/CaseReferences'
import { stageLabels, stageOf } from '@/client/utils/caseFilters'
import {
  Button,
  Tag,
  IconChevronLeftOutlineRegular,
  IconEditOutlineRegular,
  IconFolderOpenOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { complete, parseSteps } from '@/shared/steps'
import { selectedEnvironment, targets } from '@/client/dsh/acceptance'
import { CaseExecution } from '@/client/components/CaseExecution'
import type { CaseDetailPageProps } from '@/types/ui/cases'

export function CaseDetailPage({
  item,
  project,
  session,
  queue,
  back,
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
  return (
    <section className="case-detail">
      <header className="detail-toolbar">
        <Button
          className="detail-back"
          size="sm"
          icon={<IconChevronLeftOutlineRegular />}
          onClick={back}
        >
          返回用例列表
        </Button>
        <div className="detail-breadcrumb">
          <span aria-hidden="true">/</span>
          <span>{stageLabels[stage]}</span>
          <span aria-hidden="true">/</span>
          <CaseReferences item={item} />
        </div>
        <div className="detail-actions">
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
      <section className="detail-run" aria-label="执行验收">
        <h2>执行验收</h2>
        {!outline || !complete(outline.steps) ? (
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
            {env && (
              <>
                <div className="detail-target">
                  <span>执行地址</span>
                  <code>{env.origin}</code>
                </div>
                <CaseExecution
                  queue={queue}
                  key={JSON.stringify([
                    name,
                    platform,
                    env.version,
                    item.version,
                  ])}
                  session={session}
                  task={{
                    path: item.path,
                    version: item.version,
                    environment: env,
                    platform,
                    count: outline.steps.length,
                    title: item.title,
                    expected: outline.steps.map((s) => s.expected),
                    actions: outline.steps.map((step) => step.action),
                  }}
                />
              </>
            )}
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
    </section>
  )
}
