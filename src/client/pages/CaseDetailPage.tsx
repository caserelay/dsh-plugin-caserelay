import { useTranslation } from '@/client/i18n'
import { CaseMarkdown } from '@/client/components/CaseMarkdown'
import { RuleList } from '@/client/components/RulePicker'
import { RunOptions } from '@/client/components/RunOptions'
import { CaseReferences } from '@/client/components/CaseReferences'
import { CaseReports } from '@/client/components/CaseReports'
import { stageOf } from '@/client/utils/caseFilters'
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
import { executionPlatforms } from '@/client/utils/batch'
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
  const t = useTranslation()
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
          <span>{t(`stage.${stage}`)}</span>
          <span aria-hidden="true">/</span>
          <CaseReferences item={item} />
        </div>
        <div className="detail-actions">
          {session && history.length > 0 && (
            <Button size="sm" variant="outline" onClick={showLatest}>
              {t('case.latestReport')}
            </Button>
          )}
          {stage === 'jira' && (
            <Button size="sm" variant="outline" onClick={promote}>
              {t('case.promote')}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            icon={<IconEditOutlineRegular />}
            onClick={edit}
          >
            {t('case.edit')}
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
            {t('case.created')}{' '}
            <time dateTime={item.createdAt}>{item.createdAt}</time>
          </span>
        )}
      </div>
      {!!related.length && (
        <div className="detail-related">
          <span>{t('case.related')}</span>
          {related.map((other) => (
            <Button
              key={other.path}
              size="sm"
              title={other.path}
              onClick={() => open(other.path)}
            >
              {t(`stage.${stageOf(other.path)}`)} ·{' '}
              {other.path.split('/').pop()?.slice(0, -3)} {other.title}
            </Button>
          ))}
        </div>
      )}
      <RuleList rules={item.resolvedRules} />
      <section className="detail-run run-settings" aria-label={t('case.run')}>
        <h2>{t('case.run')}</h2>
        {item.ruleError ? (
          <p role="alert">{t.message(item.ruleError)}</p>
        ) : !outline || !complete(outline.steps) ? (
          <p>{t('case.incomplete')}</p>
        ) : !session || !queue ? (
          <p>{t('case.openSession')}</p>
        ) : (
          <RunOptions
            environments={options}
            environment={name}
            choose={choose}
            platforms={platforms}
            platform={platform}
            setPlatform={setPlatform}
          >
            <CaseExecution
              queue={queue}
              session={session}
              tasks={
                env
                  ? executionPlatforms(platform).map((target) => ({
                      path: item.path,
                      rules: item.resolvedRules,
                      version: item.version,
                      environment: env,
                      platform: target,
                      count: outline.steps.length,
                      title: item.title,
                      expected: outline.steps.map((s) => s.expected),
                      actions: outline.steps.map((step) => step.action),
                    }))
                  : []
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
                    {t.section(heading)}
                    {heading === '操作步骤' && (
                      <span>
                        {t('common.steps', { count: outline.steps.length })}
                      </span>
                    )}
                  </h2>
                  {heading === '操作步骤' ? (
                    outline.steps.map(({ action, expected }, i) => (
                      <div className="step-card" key={i}>
                        <Tag tone="info">
                          {t('steps.number', { step: i + 1 })}
                        </Tag>
                        <CaseMarkdown text={action} />
                        <b>{t('section.expected')}</b>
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
        aria-label={t('case.reports')}
      >
        <h2>
          {t('case.reports')}
          {history.length > 0 && (
            <span>{t('common.reports', { count: history.length })}</span>
          )}
        </h2>
        {!session || !snapshot ? (
          <p>{t('case.reportsSession')}</p>
        ) : history.length ? (
          <CaseReports
            jobs={snapshot.jobs}
            reports={history}
            session={session}
            expanded={expanded}
            toggle={setExpanded}
          />
        ) : (
          <p role="status">
            {snapshot.loading
              ? t('case.loadingReports')
              : snapshot.error
                ? t('case.reportError')
                : t('case.noReports')}
          </p>
        )}
      </section>
    </section>
  )
}
