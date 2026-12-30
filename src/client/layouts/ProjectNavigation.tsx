import { paths } from '@/client/router/routes'
import { stageLabels } from '@/client/utils/caseFilters'
import {
  Button,
  Menu,
  IconChevronDownOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { useProjectRouter } from '@/client/router/useProjectRouter'
import type { ProjectNavigationProps } from '@/types/ui/project'

export function ProjectNavigation({
  busy,
  switchProject,
  refresh,
}: ProjectNavigationProps) {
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
      label: '用例',
      items: [
        {
          id: paths.cases,
          label: '全部用例',
          action: () => navigate(paths.cases),
        },
        {
          id: paths.jira,
          label: stageLabels.jira,
          action: () => navigate(paths.jira),
        },
        {
          id: paths.regression,
          label: stageLabels.regression,
          action: () => navigate(paths.regression),
        },
        { id: 'case-rules', type: 'separator' as const },
        {
          id: paths.rules,
          label: '业务规则',
          action: () => navigate(paths.rules),
        },
        { id: 'case-actions', type: 'separator' as const },
        {
          id: paths.generate,
          label: '生成用例 (AI)',
          action: () => navigate(paths.generate),
        },
        {
          id: paths.create,
          label: '新建用例',
          action: () => navigate(paths.create),
        },
      ],
    },
    {
      label: '任务',
      items: [
        {
          id: paths.tasks,
          label: '任务中心',
          action: () => navigate(paths.tasks),
        },
      ],
    },
    {
      label: '报告',
      items: [
        {
          id: paths.reports,
          label: '验收报告',
          action: () => navigate(paths.reports),
        },
        {
          id: paths.exceptions,
          label: '异常报告',
          action: () => navigate(paths.exceptions),
        },
      ],
    },
    {
      label: '环境',
      items: [
        {
          id: paths.environments,
          label: '测试环境',
          action: () => navigate(paths.environments),
        },
        {
          id: paths.check,
          label: '依赖检查',
          action: () => navigate(paths.check),
        },
      ],
    },
    {
      label: '项目',
      items: [
        {
          id: 'switch',
          label: '切换项目',
          disabled: busy,
          action: switchProject,
        },
        { id: 'refresh', label: '重新读取', disabled: busy, action: refresh },
      ],
    },
  ]
  return (
    <nav aria-label="项目功能" className="project-nav">
      {groups.map(({ label, items }) => {
        const expanded = open === label
        const active = items.some((item) => item.id === page)
        if (items.length === 1)
          return (
            <Button
              key={label}
              size="sm"
              className="nav-trigger"
              data-current={active}
              onClick={() => {
                setOpen('')
                items[0].action?.()
              }}
            >
              {label}
            </Button>
          )
        return (
          <Menu
            key={label}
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
                onClick={() => setOpen(expanded ? '' : label)}
              >
                {label}
                <IconChevronDownOutlineRegular size={14} />
              </Button>
            }
            items={items}
            selectedId={active ? page : undefined}
            onClose={() =>
              setOpen((current) => (current === label ? '' : current))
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
