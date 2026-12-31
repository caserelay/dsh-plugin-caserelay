import { errorNotice, type Notice } from '@/shared/messages'
import { useTranslation } from '@/client/i18n'
import { RunActions, RunOptions } from '@/client/components/RunOptions'
import {
  RulePicker,
  RuleList,
  useAdditionalRules,
} from '@/client/components/RulePicker'
import { ExecutionPrompt } from '@/client/components/ExecutionPrompt'
import {
  Button,
  Checkbox,
  IconChevronLeftOutlineRegular,
  IconPlayOutlineRegular,
  Tag,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { selectedEnvironment, targets } from '@/client/dsh/acceptance'
import {
  planByPlatform,
  supportsPlatform,
  startPlans,
} from '@/client/utils/batch'
import { platformOptions } from '@/shared/cases'
import type { BatchPageProps } from '@/types/ui/batch'

export function BatchPage({
  scope,
  project,
  session,
  back,
  queue,
  started,
}: BatchPageProps) {
  const t = useTranslation()
  const [linked, setLinked] = useState(false)
  const items = useMemo(
    () => (linked ? scope.items.concat(scope.linked || []) : scope.items),
    [linked, scope],
  )
  const options = project.environments.filter((env) =>
    items.some((item) => targets(item, project).includes(env)),
  )
  const [selected, choose] = useState('')
  const env = selectedEnvironment(options, selected)
  const name = env?.name ?? ''
  const platforms = platformOptions.filter((p) =>
    items.some((item) => supportsPlatform(item, p)),
  )
  const [choice, setPlatform] = useState('pc')
  const platform = platforms.length === 1 ? platforms[0] : choice
  const [extraPrompt, setExtraPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Notice>('')
  // 切页后任务仍可入队，但完成回调不能把用户从新页面带走。
  const mounted = useRef(false)
  useLayoutEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const { picker, extra, invalid } = useAdditionalRules()
  const plans = planByPlatform(items, project, name, platform, extra)
  const runnable = plans.filter((plan) => plan.ready.length)
  const count = runnable.reduce((sum, plan) => sum + plan.ready.length, 0)
  const disabled = invalid || busy || !queue || !session || !env || !count
  let hint = ''
  if (!session || !queue) hint = t('run.sessionRequired')
  else if (env && !count) hint = t('run.noCases')

  function start() {
    if (!queue || disabled) return
    setBusy(true)
    setError('')
    void startPlans(
      queue,
      scope.title,
      'batch',
      runnable.map(({ rows }) =>
        rows.map(({ item, task, reason }) => ({
          title: item.title,
          path: item.path,
          task,
          reason,
        })),
      ),
      extraPrompt,
    ).then(
      () => {
        if (mounted.current) started()
      },
      (e) => {
        setBusy(false)
        setError(errorNotice(e, 'error.start'))
      },
    )
  }

  return (
    <section className="batch-view">
      <header>
        <h1>{t.batch(scope.title)}</h1>
        <Button
          size="sm"
          icon={<IconChevronLeftOutlineRegular />}
          onClick={back}
        >
          {t('nav.backCases')}
        </Button>
      </header>
      {scope.groupStage && (
        <div className="batch-scope">
          <span>
            {t(scope.groupStage === 'jira' ? 'batch.issue' : 'batch.group', {
              count: scope.items.length,
            })}
          </span>
          {scope.linked && scope.linked.length > 0 && (
            <Checkbox
              label={t('batch.linked', { count: scope.linked.length })}
              checked={linked}
              onChange={setLinked}
            />
          )}
        </div>
      )}

      <section
        className="batch-settings run-settings"
        aria-label={t('run.settings')}
      >
        <h2>{t('run.settings')}</h2>
        <RunOptions
          environments={options}
          environment={name}
          choose={choose}
          platforms={platforms}
          platform={platform}
          setPlatform={setPlatform}
        >
          <RulePicker {...picker} />
          <ExecutionPrompt
            batch
            value={extraPrompt}
            onChange={setExtraPrompt}
            disabled={disabled}
            tasks={runnable.map(({ ready }) => ready[0])}
          />
          <RunActions>
            <Button
              variant="primary"
              icon={<IconPlayOutlineRegular />}
              disabled={disabled}
              title={t('run.monitorHint')}
              onClick={start}
            >
              {t('batch.start', { count })}
            </Button>
          </RunActions>
          {hint && <div role="status">{hint}</div>}
          {error && <div role="alert">{t.message(error)}</div>}
        </RunOptions>
      </section>

      {plans.map(({ platform: target, rows, ready }) => {
        const heading =
          plans.length > 1
            ? t('batch.platform', {
                platform: t(
                  target === 'pc' ? 'platform.desktop' : 'platform.mobile',
                ),
              })
            : t('run.plan')
        return (
          <section key={target} className="batch-plan" aria-label={heading}>
            <header>
              <h2>
                {heading}{' '}
                <span>{t('common.total', { count: rows.length })}</span>
              </h2>
              {env && (
                <div className="batch-counts" role="status">
                  <span>
                    {t('status.pending')} <strong>{ready.length}</strong>
                  </span>
                  <span>
                    {t('status.skipped')}{' '}
                    <strong>{rows.length - ready.length}</strong>
                  </span>
                </div>
              )}
            </header>
            <ol>
              {rows.map(({ item, task, reason }) => (
                <li key={item.path} className="batch-row">
                  <strong>{item.title}</strong>
                  <small>{item.path}</small>
                  <RuleList rules={task?.rules} />
                  {env && reason && (
                    <span className="batch-reason">{t.message(reason)}</span>
                  )}
                  {env && (
                    <Tag tone={reason ? 'neutral' : 'info'}>
                      {reason ? t('status.skipped') : t('status.pending')}
                    </Tag>
                  )}
                </li>
              ))}
            </ol>
          </section>
        )
      })}
    </section>
  )
}
