import { CaseListItem } from '@/client/pages/CaseListPage/CaseListItem'
import { CaseStageList } from '@/client/pages/CaseListPage/CaseStageList'
import { RuleEditor } from '@/client/pages/CaseListPage/RuleEditor'
import {
  catalogCases,
  filterCases,
  stageLabels,
} from '@/client/utils/caseFilters'
import { platformOptions } from '@/shared/cases'
import { Disclosure } from '@/client/components/Disclosure'
import { useProjectRouter } from '@/client/router/useProjectRouter'
import { paths, detailRoute } from '@/client/router/routes'
import { createGroupLookup, toggleCases } from '@/client/utils/batch'
import { Pagination, PageSummary } from '@/client/components/Pagination'
import { paginate } from '@/client/utils/pagination'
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

const stageFilters = Object.entries(stageLabels).map(([id, label]) => ({
  id,
  label,
}))
const platformFilters = platformOptions.map((id) => ({
  id,
  label: id.toUpperCase(),
}))

export function CaseListPage({
  saveRule,
  stage,
  items,
  errors,
  loading,
  message,
  edit,
  scrollToTop,
  resetVersion,
}: CaseListPageProps) {
  const { navigate, openBatch } = useProjectRouter()
  const [editingRule, editRule] = useState<CaseItem>()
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
        (e) => !e.startsWith(stage === 'jira' ? 'regression/' : 'jira/'),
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
  const navigation = { label: '用例', page, pages, change: changePage }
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
  function renderGroupAction(key: string, visible?: number) {
    const group = findGroup(key)
    if (!group) return null
    const action = groupStage === 'jira' ? '执行整单' : '执行整组'
    const title = action + ' ' + group.key
    const total = group.cases.length
    const item = group.cases[0]
    const label = title + '（' + total + '）'
    return (
      <>
        {visible !== undefined && !group.incomplete && (
          <span>
            {visible < total ? `本页 ${visible} / ${total} 条` : `${total} 条`}
          </span>
        )}
        {visible !== undefined && (
          <Button
            size="sm"
            className="rule-action"
            data-configured={!!item.rule}
            aria-label={'业务规则 ' + group.key}
            title={item.rule?.title ?? '添加业务规则'}
            onClick={() => editRule(item)}
          >
            业务规则
          </Button>
        )}
        {item.ruleError && (
          <span className="group-warning">业务规则读取异常</span>
        )}
        {group.incomplete && (
          <span className="group-warning">有用例读取异常，请先修复。</span>
        )}
        <Button
          size="sm"
          variant={visible === undefined ? 'primary' : 'outline'}
          icon={<IconPlayOutlineRegular />}
          aria-label={label}
          disabled={group.incomplete || !!item.ruleError}
          onClick={() =>
            openBatch({
              title,
              groupStage,
              items: group.cases,
              linked: group.linked,
            })
          }
        >
          {visible === undefined ? label : action}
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
      {editingRule && (
        <RuleEditor
          item={editingRule}
          save={saveRule}
          close={() => editRule(undefined)}
        />
      )}
      <header className="case-toolbar">
        <h1>{stage ? stageLabels[stage] + '用例' : '全部用例'}</h1>
        <Button
          variant="primary"
          className="new-case"
          icon={<IconPlusOutlineRegular />}
          onClick={() => edit('new')}
        >
          新建用例
        </Button>
        <Button variant="outline" onClick={() => navigate(paths.generate)}>
          AI 生成用例
        </Button>
      </header>
      <div className="case-tools" data-stage={stage}>
        <div className="filters">
          {!stage && (
            <FilterMenu
              multiple
              label="测试阶段"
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
            label="适用平台"
            options={platformFilters}
            value={platforms}
            onChange={(v) => {
              setPlatforms(v)
              setPage(1)
            }}
          />
          <FilterMenu
            multiple
            label="分类"
            placeholder="选择分类"
            options={categoryOptions}
            value={categories}
            onChange={(v) => {
              setCategories(v)
              setPage(1)
            }}
          />
          <FilterMenu
            multiple
            label="标签"
            placeholder="选择标签"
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
          aria-label="搜索用例"
          placeholder={
            stage
              ? '搜索标题、用例或 Jira 编号'
              : '搜索 Jira、用例号、标题或摘要'
          }
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setPage(1)
          }}
        />
      </div>
      <PageSummary
        {...navigation}
        count={matches.length + ' 条用例'}
        first={first}
        last={last}
        loading={loading}
        clear={filtered ? clearFilters : undefined}
        message={message}
      />
      {!loading && ordered.length > 0 && (
        <div className="batch-tools">
          <Checkbox
            label="本页全选"
            checked={!!rows.length && onPage === rows.length}
            indeterminate={onPage > 0 && onPage < rows.length}
            disabled={!rows.length}
            onChange={(v) => setChecked((old) => toggleCases(old, rows, v))}
          />
          {pages > 1 && (
            <Button
              size="sm"
              onClick={() =>
                setChecked((old) => toggleCases(old, matches, true))
              }
            >
              全选筛选结果（{matches.length}）
            </Button>
          )}
          {!!chosen.length && (
            <>
              <Button size="sm" onClick={() => setChecked(new Set())}>
                清空选择
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  openBatch({ title: '批量执行', items: chosen })
                  setChecked(new Set())
                }}
              >
                批量执行（{chosen.length}）
              </Button>
            </>
          )}
          {!stage && renderGroupAction(query)}
        </div>
      )}
      {visibleErrors.length > 0 && (
        <Disclosure title={'读取异常（' + visibleErrors.length + '）'}>
          {visibleErrors.map((e) => (
            <p key={e}>{e}</p>
          ))}
        </Disclosure>
      )}
      {!loading &&
        (stage ? (
          <CaseStageList
            rows={rows}
            renderRow={renderRow}
            renderGroupAction={renderGroupAction}
          />
        ) : (
          rows.map(renderRow)
        ))}
      {!loading &&
        (!matches.length ? (
          <div className="empty-cases">
            {filtered
              ? '没有符合筛选条件的用例'
              : '还没有用例，点击「新建用例」开始。'}
          </div>
        ) : (
          <Pagination
            {...navigation}
            unit="条"
            size={size}
            resize={(n) => {
              setSize(n)
              changePage(1)
            }}
          />
        ))}
    </section>
  )
}
