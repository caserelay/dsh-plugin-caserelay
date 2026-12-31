import { originalText } from '@/shared/messages'
import { useTranslation } from '@/client/i18n'
import { GenerateButton } from './GenerateButton'
import { CaseListItem } from '@/client/pages/CaseListPage/CaseListItem'
import { CaseStageList } from '@/client/pages/CaseListPage/CaseStageList'
import { catalogCases, filterCases } from '@/client/utils/caseFilters'
import { platformOptions } from '@/shared/cases'
import { Disclosure } from '@/client/components/Disclosure'
import { DeleteButton } from '@/client/components/DeleteButton'
import { useProjectRouter } from '@/client/router/useProjectRouter'
import { detailRoute } from '@/client/router/routes'
import { createGroupLookup, errorPath, toggleCases } from '@/client/utils/batch'
import { Pagination, PageSummary } from '@/client/components/Pagination'
import { paginate } from '@/client/utils/pagination'
import { ListEmptyState } from '@/client/components/ListEmptyState'
import { FilterMenu } from '@/client/components/FilterMenu'
import {
  Checkbox,
  Button,
  Input,
  IconPlayOutlineRegular,
  IconSearchOutlineRegular,
  IconPlusOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useState, useEffect, useMemo } from 'react'
import type { CaseListPageProps } from '@/types/ui/cases'
import type { CaseItem } from '@/types/cases'

const platformFilters = platformOptions.map((id) => ({
  id,
  label: id.toUpperCase(),
}))

export function CaseListPage({
  session,
  stage,
  items,
  errors,
  loading,
  message,
  edit,
  remove,
  scrollToTop,
  resetVersion,
}: CaseListPageProps) {
  const t = useTranslation()
  const emptyDescriptions = {
    cases: t('cases.emptyHint'),
    jira: t('cases.jiraHint'),
    regression: t('cases.regressionHint'),
  }

  const stageFilters = (['jira', 'regression'] as const).map((id) => ({
    id,
    label: t(`stage.${id}`),
  }))
  const { navigate, openBatch } = useProjectRouter()
  const [requested, setPage] = useState(1)
  const [size, setSize] = useState(10)
  function changePage(next: number) {
    setPage(next)
    scrollToTop()
  }
  function clearFilters() {
    setQuery('')
    setCategories([])
    setTags([])
    setStages([])
    setPlatforms([])
    setPage(1)
  }
  const [checked, setChecked] = useState(new Set<string>())
  const [query, setQuery] = useState('')
  const [categories, setCategories] = useState<string[]>([])
  const [stages, setStages] = useState<string[]>([])
  const [platforms, setPlatforms] = useState<string[]>([])
  const [tags, setTags] = useState<string[]>([])

  useEffect(() => {
    clearFilters()
  }, [resetVersion])
  useEffect(() => {
    setChecked(
      (old) => new Set(items.filter((i) => old.has(i.path)).map((i) => i.path)),
    )
  }, [items])
  const ordered = useMemo(() => catalogCases(items, stage), [items, stage])
  const visibleErrors = stage
    ? errors.filter(
        (e) =>
          !errorPath(e).startsWith(stage === 'jira' ? 'regression/' : 'jira/'),
      )
    : errors
  const { matches, categoryOptions, tagOptions } = filterCases(ordered, {
    query,
    stages,
    platforms,
    categories,
    tags,
  })
  const { page, pages, rows, first, last } = paginate(matches, requested, size)
  const navigation = {
    label: t('common.case'),
    page,
    pages,
    change: changePage,
  }
  const groupStage = stage ?? 'jira'
  const findGroup = useMemo(
    () => createGroupLookup(items, errors, groupStage),
    [items, errors, groupStage],
  )
  const chosen = items.filter((item) => checked.has(item.path))
  const onPage = rows.filter((item) => checked.has(item.path)).length
  const filtered = Boolean(
    query ||
    categories.length ||
    tags.length ||
    stages.length ||
    platforms.length,
  )
  const hasCases = ordered.length > 0
  const empty = !loading && !hasCases && !visibleErrors.length

  function renderGroupAction(key: string, visible?: number) {
    const group = findGroup(key)
    if (!group) return null
    const action = groupStage === 'jira' ? 'run.issueAction' : 'run.groupAction'
    const title = originalText(action) + ' ' + group.key
    const total = group.cases.length
    const actionLabel = t(action)
    const label = t('common.count', {
      label: actionLabel + ' ' + group.key,
      count: total,
    })
    const grouped = visible !== undefined
    return (
      <>
        {grouped && visible < total && !group.incomplete && (
          <span>{t('cases.here', { count: visible })}</span>
        )}
        {group.incomplete && (
          <span className="group-warning">{t('cases.readError')}</span>
        )}
        <Button
          size="sm"
          variant={grouped ? 'outline' : 'primary'}
          icon={<IconPlayOutlineRegular />}
          aria-label={label}
          disabled={group.incomplete}
          onClick={() =>
            openBatch({
              title,
              groupStage,
              items: group.cases,
              linked: group.linked,
            })
          }
        >
          {grouped ? actionLabel : label}
          {grouped && !group.incomplete && (
            <span className="group-total">
              {t('common.items', { count: total })}
            </span>
          )}
        </Button>
      </>
    )
  }
  function renderRow(item: CaseItem) {
    return (
      <CaseListItem
        key={item.path}
        item={item}
        grouped={!!stage}
        checked={checked.has(item.path)}
        onCheck={(v) => setChecked((old) => toggleCases(old, [item], v))}
        onOpen={() => navigate(detailRoute(item.path))}
        onEdit={() => edit(item)}
        onDelete={() => remove(item)}
        onCategory={(category) => {
          setCategories([category])
          changePage(1)
        }}
        onTag={(tag) => {
          setTags([tag])
          changePage(1)
        }}
      />
    )
  }
  return (
    <section className="case-library">
      <header className="case-toolbar">
        <h1>
          {t(
            stage === 'jira'
              ? 'cases.jira'
              : stage === 'regression'
                ? 'cases.regression'
                : 'nav.all',
          )}
        </h1>
        {!empty && (
          <Button
            variant="primary"
            className="new-case"
            icon={<IconPlusOutlineRegular />}
            onClick={() => edit('new')}
          >
            {t('nav.new')}
          </Button>
        )}
        <GenerateButton session={session} />
      </header>
      {hasCases && (
        <div className="case-tools" data-stage={stage}>
          <div className="filters">
            {!stage && (
              <FilterMenu
                multiple
                label={t('case.stage')}
                options={stageFilters}
                value={stages}
                onChange={(v) => {
                  setStages(v)
                  setPage(1)
                }}
              />
            )}
            <FilterMenu
              multiple
              label={t('case.platform')}
              options={platformFilters}
              value={platforms}
              onChange={(v) => {
                setPlatforms(v)
                setPage(1)
              }}
            />
            <FilterMenu
              multiple
              label={t('case.category')}
              placeholder={t('filter.category')}
              options={categoryOptions}
              value={categories}
              onChange={(v) => {
                setCategories(v)
                setPage(1)
              }}
            />
            <FilterMenu
              multiple
              label={t('case.tags')}
              placeholder={t('filter.tags')}
              options={tagOptions}
              value={tags}
              onChange={(v) => {
                setTags(v)
                setPage(1)
              }}
            />
          </div>
          <Input
            className="case-search"
            icon={<IconSearchOutlineRegular />}
            aria-label={t('filter.searchCases')}
            placeholder={
              stage ? t('filter.stagePlaceholder') : t('filter.casePlaceholder')
            }
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setPage(1)
            }}
          />
        </div>
      )}
      {(loading || matches.length > 0) && (
        <PageSummary
          {...navigation}
          count={t('common.cases', { count: matches.length })}
          first={first}
          last={last}
          loading={loading}
          clear={filtered ? clearFilters : undefined}
          message={t.message(message)}
        />
      )}
      {!loading && (rows.length > 0 || chosen.length > 0) && (
        <div className="batch-tools">
          <Checkbox
            label={t('common.selectPage')}
            checked={!!rows.length && onPage === rows.length}
            indeterminate={onPage > 0 && onPage < rows.length}
            disabled={!rows.length}
            onChange={(v) => setChecked((old) => toggleCases(old, rows, v))}
          />
          {!!chosen.length && (
            <>
              <Button size="sm" onClick={() => setChecked(new Set())}>
                {t('common.clearSelection')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  openBatch({ title: originalText('run.batch'), items: chosen })
                  setChecked(new Set())
                }}
              >
                {t('cases.runSelected', { count: chosen.length })}
              </Button>
              <DeleteButton
                kind="bulk"
                subject="case"
                items={chosen.map(({ title, path }) => ({
                  key: path,
                  title,
                  detail: path,
                }))}
                offPage={chosen.length - onPage}
                onConfirm={() => remove(chosen)}
              />
            </>
          )}
          {!stage && renderGroupAction(query)}
        </div>
      )}
      {visibleErrors.length > 0 && (
        <Disclosure
          title={t('cases.readErrors', { count: visibleErrors.length })}
        >
          {visibleErrors.map((e) => (
            <p key={t.message(e)}>{t.message(e)}</p>
          ))}
        </Disclosure>
      )}
      {!loading && !matches.length && message && (
        <p role="status">{t.message(message)}</p>
      )}
      {empty && (
        <ListEmptyState
          badge={<IconPlusOutlineRegular size={16} />}
          title={t(
            stage === 'jira'
              ? 'cases.noJira'
              : stage === 'regression'
                ? 'cases.noRegression'
                : 'cases.empty',
          )}
          description={emptyDescriptions[stage ?? 'cases']}
          action={t('nav.new')}
          onAction={() => edit('new')}
        />
      )}
      {!loading && hasCases && !matches.length && (
        <ListEmptyState
          badge={<IconSearchOutlineRegular size={16} />}
          title={t('cases.noMatches')}
          description={t('filter.tryAgain')}
          action={t('common.resetFilters')}
          onAction={clearFilters}
        />
      )}
      {!loading && matches.length > 0 && (
        <>
          {stage ? (
            <CaseStageList
              rows={rows}
              renderRow={renderRow}
              renderGroupAction={renderGroupAction}
            />
          ) : (
            rows.map(renderRow)
          )}
          <Pagination
            {...navigation}
            unit="items"
            size={size}
            resize={(n) => {
              setSize(n)
              changePage(1)
            }}
          />
        </>
      )}
    </section>
  )
}
