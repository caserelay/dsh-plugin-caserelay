import { useTranslation } from '@/client/i18n'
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
  const t = useTranslation()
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
    label: t(value === 'pc' ? 'platform.desktop' : 'platform.mobile'),
  }))
  if (platforms.length > 1)
    segments.push({ value: 'both', label: t('run.both') })
  const tab = segments.length > 1 ? id + '-' + platform : undefined
  const address = target
    ? target.origin || t('run.local')
    : environments.length
      ? t('run.envRequired')
      : '—'
  return (
    <>
      <div className="batch-tools run-environment">
        <b>{t('run.environment')}</b>
        {!environments.length ? (
          <span>{t('run.noEnv')}</span>
        ) : fixed || environments.length === 1 ? (
          <Tag>{environments[0].name}</Tag>
        ) : (
          <FilterMenu
            clearable={false}
            label={t('run.environment')}
            placeholder={t('run.chooseEnv')}
            options={environments.map(({ name }) => name)}
            value={props.environment}
            onChange={props.choose}
          />
        )}
      </div>
      <div className="batch-tools">
        <b>{t('run.platform')}</b>
        {fixed || segments.length === 1 ? (
          <Tag>{segments[0].label}</Tag>
        ) : (
          <div className="run-segments">
            <SegmentedControl
              id={id}
              label={t('run.platform')}
              value={platform}
              options={segments}
              onChange={props.setPlatform}
            />
          </div>
        )}
      </div>
      <div className="run-target" title={t('run.address')}>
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
  const t = useTranslation()
  const { navigate, page } = useProjectRouter()
  return (
    <div className="task-controls">
      <Button
        title={page === 'batch' ? t('run.leave') : undefined}
        onClick={() => navigate(paths.tasks)}
      >
        {t('task.center')}
      </Button>
      {children}
    </div>
  )
}
