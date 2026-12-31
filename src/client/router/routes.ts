import { generatePath, matchRoutes } from 'react-router'
import type { Page } from '@/types/ui/routes'

export const paths = {
  cases: '/cases',
  jira: '/cases/jira',
  regression: '/cases/regression',
  rules: '/cases/rules',
  generate: '/cases/generate',
  create: '/cases/new',
  detail: '/cases/detail/*',
  edit: '/cases/edit/*',
  promote: '/cases/promote/*',
  batch: '/cases/batch',
  environments: '/environments',
  check: '/check',
  tasks: '/tasks',
  reports: '/reports',
  exceptions: '/reports/exceptions',
  projects: '/projects',
} as const

export const projectHome = paths.tasks

const routes = (Object.keys(paths) as Page[]).map((id) => ({
  id,
  path: paths[id],
}))
export function matchPage(pathname: string) {
  const match = matchRoutes(routes, pathname)?.[0]
  return { page: match?.route.id, casePath: match?.params['*'] }
}

export function caseListPage(page: Page | undefined) {
  if (page === 'cases' || page === 'jira' || page === 'regression') return page
}

export const detailRoute = (path: string) =>
  generatePath(paths.detail, { '*': path })
export const editRoute = (path: string, copy = false) =>
  generatePath(copy ? paths.promote : paths.edit, { '*': path })
