import { SegmentedControl, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useId } from 'react'
import { FilterMenu } from '@/client/components/FilterMenu'
import type { RunOptionsProps } from '@/types/ui/execution'

export function RunOptions({
  environments,
  environment,
  choose,
  platforms,
  platform,
  setPlatform,
  children,
}: RunOptionsProps) {
  const id = useId()
  const segments = platforms.map((value) => ({
    value,
    label: value === 'pc' ? '电脑端' : '移动端',
  }))
  const tab = id + '-' + platform
  return (
    <>
      <div className="batch-tools run-environment">
        <b>环境</b>
        {!environments.length ? (
          <span>没有匹配的测试环境。</span>
        ) : environments.length === 1 ? (
          <Tag>{environments[0].name}</Tag>
        ) : (
          <FilterMenu
            clearable={false}
            label="环境"
            placeholder="请选择环境"
            options={environments.map(({ name }) => name)}
            value={environment}
            onChange={choose}
          />
        )}
      </div>
      <div className="batch-tools">
        <b>平台</b>
        {segments.length === 1 ? (
          <Tag>{segments[0].label}</Tag>
        ) : (
          <div className="run-segments">
            <SegmentedControl
              id={id}
              label="平台"
              value={platform}
              options={segments}
              onChange={setPlatform}
            />
          </div>
        )}
      </div>
      {segments.length > 1 ? (
        <div role="tabpanel" id={tab + '-panel'} aria-labelledby={tab}>
          {children}
        </div>
      ) : (
        children
      )}
    </>
  )
}
