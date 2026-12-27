import { RunOptions } from '@/client/components/RunOptions'
import { Button, Checkbox, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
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
  const items = linked ? scope.items.concat(scope.linked || []) : scope.items
  const options = project.environments.filter((env) =>
    items.some((item) => targets(item, project).includes(env)),
  )
  const [selected, choose] = useState('')
  const env = selectedEnvironment(options, selected)
  const name = env?.name ?? ''
  const [platform, setPlatform] = useState('pc')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const plan = planBatch(items, project, name, platform)
  const count = plan.filter((row) => row.task).length
  return (
    <section className="batch-view">
      <header>
        <h2>{scope.title}</h2>
        <Button onClick={back}>返回用例列表</Button>
      </header>
      {error && <p role="alert">{error}</p>}
      {scope.linked && (
        <p>
          包含该工单目录下的全部 {scope.items.length}{' '}
          条用例，不受分页、分类或标签限制。
        </p>
      )}
      {!!scope.linked?.length && (
        <Checkbox
          label={'包含关联回归用例（' + scope.linked.length + ' 条）'}
          checked={linked}
          onChange={setLinked}
        />
      )}
      <RunOptions
        environments={options}
        environment={name}
        choose={choose}
        platforms={['pc', 'mb']}
        platform={platform}
        setPlatform={setPlatform}
      >
        {env && (
          <p>
            {env.origin} · 将依次执行 {count} 条，跳过 {items.length - count} 条
          </p>
        )}
        <div className="batch-tools">
          <Button
            variant="primary"
            disabled={busy || !queue || !session || !env || !count}
            onClick={() => {
              setBusy(true)
              setError('')
              void queue
                ?.start(
                  scope.title,
                  'batch',
                  plan.map(({ item, task, reason }) => ({
                    title: item.title,
                    path: item.path,
                    task,
                    reason,
                  })),
                )
                .then(started, (e) => {
                  setBusy(false)
                  setError(e instanceof Error ? e.message : '创建任务失败。')
                })
            }}
          >
            开始执行（{count}）
          </Button>
          {!session
            ? '请先打开会话。'
            : !env
              ? '请选择环境。'
              : '可在任务中心查看进度、暂停或终止。'}
        </div>
      </RunOptions>
      {plan.map(({ item, reason }) => (
        <div key={item.path} className="batch-row">
          <div>
            <b>{item.title}</b>
            <small>{item.path}</small>
          </div>
          {env && (
            <Tag tone={reason ? 'neutral' : 'info'}>
              {reason ? '跳过 · ' + reason : '待执行'}
            </Tag>
          )}
        </div>
      ))}
    </section>
  )
}
