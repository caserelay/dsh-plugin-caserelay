import { RunOptions } from '@/client/components/RunOptions'
import { RulePreview } from '@/client/components/RulePreview'
import { ruleFolder } from '@/shared/rules'
import { ExecutionPrompt } from '@/client/components/ExecutionPrompt'
import {
  Button,
  Checkbox,
  IconChevronLeftOutlineRegular,
  IconGlobeOutlineRegular,
  IconPlayOutlineRegular,
  Tag,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { selectedEnvironment, targets } from '@/client/dsh/acceptance'
import { planBatch } from '@/client/utils/batch'
import type { BatchPageProps } from '@/types/ui/batch'

export function BatchPage({
  scope,
  project,
  session,
  back,
  queue,
  started,
}: BatchPageProps) {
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
  const [platform, setPlatform] = useState('pc')
  const [extraPrompt, setExtraPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // 切页后任务仍可入队，但完成回调不能把用户从新页面带走。
  const mounted = useRef(false)
  useLayoutEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const plan = useMemo(
    () => planBatch(items, project, name, platform),
    [items, project, name, platform],
  )
  const ready = plan.filter((row) => row.task)
  const count = ready.length
  const rules = new Map(
    ready.flatMap(({ item }) =>
      item.rule ? [[ruleFolder(item.path), item.rule] as const] : [],
    ),
  )
  const disabled = busy || !queue || !session || !env || !count
  const skipped = plan.length - count
  let hint = ''
  if (!session || !queue) hint = '请先打开会话。'
  else if (!env && options.length) hint = '请先选择环境。'
  else if (env && !count) hint = '当前设置下没有可执行的用例。'

  function start() {
    if (!queue || disabled) return
    setBusy(true)
    setError('')
    void queue
      .start(
        scope.title,
        'batch',
        plan.map(({ item, task, reason }) => ({
          title: item.title,
          path: item.path,
          task,
          reason,
        })),
        extraPrompt,
      )
      .then(
        () => {
          if (mounted.current) started()
        },
        (e) => {
          setBusy(false)
          setError(e instanceof Error ? e.message : '创建任务失败。')
        },
      )
  }

  return (
    <section className="batch-view">
      <header>
        <h1>{scope.title}</h1>
        <Button
          size="sm"
          icon={<IconChevronLeftOutlineRegular />}
          onClick={back}
        >
          返回用例列表
        </Button>
      </header>
      {scope.groupStage && (
        <div className="batch-scope">
          <span>
            {scope.groupStage === 'jira' ? '整单' : '整组'}共{' '}
            {scope.items.length} 条用例，不受分页和筛选影响。
          </span>
          {scope.linked && scope.linked.length > 0 && (
            <Checkbox
              label={'包含关联回归用例（' + scope.linked.length + ' 条）'}
              checked={linked}
              onChange={setLinked}
            />
          )}
        </div>
      )}

      <section className="batch-settings" aria-label="执行设置">
        <h2>执行设置</h2>
        <RunOptions
          environments={options}
          environment={name}
          choose={choose}
          platforms={['pc', 'mb']}
          platform={platform}
          setPlatform={setPlatform}
        >
          {Array.from(rules, ([folder, rule]) => (
            <RulePreview key={folder} folder={folder} rule={rule} />
          ))}
          <ExecutionPrompt
            batch
            value={extraPrompt}
            onChange={setExtraPrompt}
            disabled={disabled}
            task={ready[0]?.task}
          />
          <Button
            variant="primary"
            icon={<IconPlayOutlineRegular />}
            disabled={disabled}
            title="执行后可在任务中心查看进度、暂停或终止"
            onClick={start}
          >
            开始执行（{count}）
          </Button>
          {hint && <div role="status">{hint}</div>}
          {error && <div role="alert">{error}</div>}
        </RunOptions>
        {env && (
          <div className="batch-target" title="执行地址">
            <IconGlobeOutlineRegular size={15} />
            <code>{env.origin}</code>
          </div>
        )}
      </section>

      <section className="batch-plan" aria-label="执行清单">
        <header>
          <h2>
            执行清单 <span>共 {plan.length} 条</span>
          </h2>
          {env && (
            <div className="batch-counts" role="status">
              <span>
                待执行 <strong>{count}</strong>
              </span>
              <span>
                跳过 <strong>{skipped}</strong>
              </span>
            </div>
          )}
        </header>
        <ol>
          {plan.map(({ item, reason }) => (
            <li key={item.path} className="batch-row">
              <strong>{item.title}</strong>
              <small>{item.path}</small>
              {env && reason && <span className="batch-reason">{reason}</span>}
              {env && (
                <Tag tone={reason ? 'neutral' : 'info'}>
                  {reason ? '跳过' : '待执行'}
                </Tag>
              )}
            </li>
          ))}
        </ol>
      </section>
    </section>
  )
}
