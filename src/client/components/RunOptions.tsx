import {
  Button,
  IconGlobeOutlineRegular,
  SegmentedControl,
  Tag,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useId, type ReactNode } from 'react'
import { useProjectRouter } from '@/client/router/useProjectRouter'
import { paths } from '@/client/router/routes'
import { FilterMenu } from '@/client/components/FilterMenu'
import type { RunOptionsProps } from '@/types/ui/execution'

export function RunOptions(props: RunOptionsProps) {
  const id = useId()
  const fixed = 'fixed' in props
  const environments = fixed ? [props.fixed.environment] : props.environments
  const target = fixed
    ? props.fixed.environment
    : environments.find((env) => env.name === props.environment)
  const platform = fixed ? props.fixed.platform : props.platform
  const platforms = fixed ? [platform] : props.platforms
  const segments = platforms.map((value) => ({
    value,
    label: value === 'pc' ? '电脑端' : '移动端',
  }))
  const tab = segments.length > 1 ? id + '-' + platform : undefined
  const address = target
    ? target.origin || '使用本机项目配置'
    : environments.length
      ? '请先选择环境'
      : '—'
  return (
    <>
      <div className="batch-tools run-environment">
        <b>环境</b>
        {!environments.length ? (
          <span>没有匹配的测试环境。</span>
        ) : fixed || environments.length === 1 ? (
          <Tag>{environments[0].name}</Tag>
        ) : (
          <FilterMenu
            clearable={false}
            label="环境"
            placeholder="请选择环境"
            options={environments.map(({ name }) => name)}
            value={props.environment}
            onChange={props.choose}
          />
        )}
      </div>
      <div className="batch-tools">
        <b>平台</b>
        {fixed || segments.length === 1 ? (
          <Tag>{segments[0].label}</Tag>
        ) : (
          <div className="run-segments">
            <SegmentedControl
              id={id}
              label="平台"
              value={platform}
              options={segments}
              onChange={props.setPlatform}
            />
          </div>
        )}
      </div>
      <div className="run-target" title="执行地址">
        <IconGlobeOutlineRegular size={15} />
        <span>{address}</span>
      </div>
      <div
        className="run-fields"
        role={tab && 'tabpanel'}
        id={tab && tab + '-panel'}
        aria-labelledby={tab}
      >
        {props.children}
      </div>
    </>
  )
}

export function RunActions({ children }: { children: ReactNode }) {
  const { navigate, page } = useProjectRouter()
  return (
    <div className="task-controls">
      <Button
        title={page === 'batch' ? '离开后将清空当前批次选择' : undefined}
        onClick={() => navigate(paths.tasks)}
      >
        任务中心
      </Button>
      {children}
    </div>
  )
}
