import { useTranslation } from '@/client/i18n'
import { paths } from '@/client/router/routes'
import {
  Button,
  Menu,
  IconChevronDownOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useState, useSyncExternalStore } from 'react'
import type { TaskQueue } from '@/client/tasks/queue'
import { useProjectRouter } from '@/client/router/useProjectRouter'
import type { ProjectNavigationProps } from '@/types/ui/project'

function TaskIndicator({ queue }: { queue: TaskQueue }) {
  const t = useTranslation()
  const running = useSyncExternalStore(queue.subscribe, queue.hasRunningTask)
  if (!running) return null
  return (
    <span
      className="task-indicator"
      role="img"
      aria-label={t('nav.running')}
      title={t('nav.running')}
    />
  )
}

export function ProjectNavigation({
  queue,
  busy,
  switchProject,
  refresh,
}: ProjectNavigationProps) {
  const t = useTranslation()
  const [open, setOpen] = useState('')
  const { page: activePage, navigate, listPage } = useProjectRouter()
  const page =
    activePage === 'promote' ||
    activePage === 'edit' ||
    activePage === 'detail' ||
    activePage === 'batch'
      ? paths[listPage]
      : activePage && paths[activePage]
  const groups = [
    {
      label: t('common.task'),
      indicator: queue && <TaskIndicator queue={queue} />,
      items: [
        {
          id: paths.tasks,
          label: t('task.center'),
          action: () => navigate(paths.tasks),
        },
      ],
    },
    {
      label: t('common.case'),
      items: [
        {
          id: paths.cases,
          label: t('nav.all'),
          action: () => navigate(paths.cases),
        },
        {
          id: paths.jira,
          label: t('stage.jira'),
          action: () => navigate(paths.jira),
        },
        {
          id: paths.regression,
          label: t('stage.regression'),
          action: () => navigate(paths.regression),
        },
        { id: 'case-rules', type: 'separator' as const },
        {
          id: paths.rules,
          label: t('rule.list'),
          action: () => navigate(paths.rules),
        },
        { id: 'case-actions', type: 'separator' as const },
        {
          id: paths.generate,
          label: t('nav.generate'),
          action: () => navigate(paths.generate),
        },
        {
          id: paths.create,
          label: t('nav.new'),
          action: () => navigate(paths.create),
        },
      ],
    },
    {
      label: t('common.report'),
      items: [
        {
          id: paths.reports,
          label: t('nav.reports'),
          action: () => navigate(paths.reports),
        },
        {
          id: paths.exceptions,
          label: t('nav.exceptions'),
          action: () => navigate(paths.exceptions),
        },
      ],
    },
    {
      label: t('run.environment'),
      items: [
        {
          id: paths.environments,
          label: t('nav.environments'),
          action: () => navigate(paths.environments),
        },
        {
          id: paths.check,
          label: t('nav.dependencies'),
          action: () => navigate(paths.check),
        },
      ],
    },
    {
      label: t('nav.project'),
      items: [
        {
          id: 'switch',
          label: t('nav.switch'),
          disabled: busy,
          action: switchProject,
        },
        {
          id: 'refresh',
          label: t('common.reload'),
          disabled: busy,
          action: refresh,
        },
      ],
    },
  ]
  return (
    <nav aria-label={t('nav.actions')} className="project-nav">
      {groups.map(({ label, items, indicator }) => {
        const groupId = items[0].id
        const expanded = open === groupId
        const active = items.some((item) => item.id === page)
        if (items.length === 1)
          return (
            <Button
              key={groupId}
              size="sm"
              className="nav-trigger"
              data-current={active}
              onClick={() => {
                setOpen('')
                items[0].action?.()
              }}
            >
              <span className="nav-label">
                {label}
                {indicator}
              </span>
            </Button>
          )
        return (
          <Menu
            key={groupId}
            portal
            align="end"
            open={expanded}
            anchor={
              <Button
                size="sm"
                className="nav-trigger"
                aria-haspopup="menu"
                aria-expanded={expanded}
                data-current={active}
                onClick={() => setOpen(expanded ? '' : groupId)}
              >
                {label}
                <IconChevronDownOutlineRegular size={14} />
              </Button>
            }
            items={items}
            selectedId={active ? page : undefined}
            onClose={() =>
              setOpen((current) => (current === groupId ? '' : current))
            }
            onSelect={(id) => {
              setOpen('')
              items.find((item) => item.id === id)?.action?.()
            }}
          />
        )
      })}
    </nav>
  )
}
