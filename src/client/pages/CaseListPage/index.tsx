import { CaseListItem } from '@/client/pages/CaseListPage/CaseListItem'
import {
  filterCases,
  newestFirst,
  stageLabels,
  stageOf,
} from '@/client/utils/caseFilters'
import { platformOptions } from '@/shared/cases'
import { Disclosure } from '@/client/components/Disclosure'
import { useProjectRouter } from '@/client/router/useProjectRouter'
import { paths, detailRoute } from '@/client/router/routes'
import { ticketScope, toggleCases } from '@/client/utils/batch'
import { CasePagination } from '@/client/pages/CaseListPage/CasePagination'
import { paginate } from '@/client/utils/pagination'
import { FilterMenu } from '@/client/components/FilterMenu'
import {
  Checkbox,
  Button,
  Input,
  Tag,
  IconSearchOutlineRegular,
  IconPlusOutlineRegular,
  IconChevronLeftOutlineRegular,
  IconChevronRightOutlineRegular,
  StateDot,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useState, useEffect, useMemo } from 'react'
import type { CaseListPageProps } from '@/types/ui/cases'

const stageFilters = Object.entries(stageLabels).map(([id, label]) => ({
  id,
  label,
}))
const platformFilters = platformOptions.map((id) => ({
  id,
  label: id.toUpperCase(),
}))

export function CaseListPage({
  items,
  errors,
  loading,
  message,
  scope,
  setScope,
  edit,
  scrollToTop,
  resetVersion,
}: CaseListPageProps) {
  const { navigate } = useProjectRouter()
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
  const ordered = useMemo(() => [...items].sort(newestFirst), [items])
  const { matches, categoryOptions, tagOptions } = filterCases(ordered, {
    query,
    stages,
    platforms,
    categories,
    tags,
  })
  const { page, pages, rows, first, last } = paginate(matches, requested, size)
  const ticket = ticketScope(items, query)
  const chosen = items.filter((item) => checked.has(item.path))
  const onPage = rows.filter((item) => checked.has(item.path)).length
  const incomplete =
    ticket && errors.some((e) => e.startsWith('jira/' + ticket.key + '/'))
  const filtered = Boolean(
    query ||
    categories.length ||
    tags.length ||
    stages.length ||
    platforms.length,
  )
  return (
    <section className="case-library">
      <header className="case-toolbar">
        <h1>全部用例</h1>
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
      <div className="case-tools">
        <div className="filters">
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
          placeholder="搜索 Jira、用例号、标题或摘要"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setPage(1)
          }}
        />
      </div>
      <div className="case-summary">
        <div role="status" className="case-count">
          {loading ? (
            <>
              <StateDot state="ongoing" />
              正在读取用例…
            </>
          ) : (
            <>
              <span>{matches.length} 条用例</span>
              {pages > 1 && (
                <span>
                  显示 {first === last ? first : first + '–' + last} · 第 {page}{' '}
                  / {pages} 页
                </span>
              )}
            </>
          )}
          {filtered && (
            <Button size="sm" onClick={clearFilters}>
              清空筛选
            </Button>
          )}
        </div>
        {message && <Tag tone="success">{message}</Tag>}
        {!loading && pages > 1 && (
          <div className="page-buttons">
            <Button
              size="sm"
              aria-label="上一页用例"
              disabled={page === 1}
              icon={<IconChevronLeftOutlineRegular />}
              onClick={() => changePage(page - 1)}
            />
            <Button
              size="sm"
              aria-label="下一页用例"
              disabled={page === pages}
              icon={<IconChevronRightOutlineRegular />}
              onClick={() => changePage(page + 1)}
            />
          </div>
        )}
      </div>
      {!loading && items.length > 0 && (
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
          {scope && (
            <Button size="sm" onClick={() => navigate(paths.batch)}>
              返回当前批次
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
                disabled={!!scope}
                onClick={() => setScope({ title: '批量执行', items: chosen })}
              >
                批量执行（{chosen.length}）
              </Button>
            </>
          )}
          {ticket && (
            <Button
              size="sm"
              variant="primary"
              disabled={incomplete || !!scope}
              onClick={() =>
                setScope({
                  title: '执行整单 ' + ticket.key,
                  items: ticket.cases,
                  linked: ticket.linked,
                })
              }
            >
              执行整单 {ticket.key}（{ticket.cases.length}）
            </Button>
          )}
          {incomplete && <span>工单有用例读取异常，请先修复。</span>}
        </div>
      )}
      {errors.length > 0 && (
        <Disclosure title={'读取异常（' + errors.length + '）'}>
          {errors.map((e) => (
            <p key={e}>{e}</p>
          ))}
        </Disclosure>
      )}
      {!loading &&
        rows.map((item) => (
          <CaseListItem
            key={item.path}
            item={item}
            stage={stageLabels[stageOf(item.path)]}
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
        ))}
      {!loading &&
        (!matches.length ? (
          <div className="empty-cases">
            {filtered
              ? '没有符合筛选条件的用例'
              : '还没有用例，点击「新建用例」开始。'}
          </div>
        ) : (
          <CasePagination
            page={page}
            pages={pages}
            size={size}
            change={changePage}
            resize={(n) => {
              setSize(n)
              changePage(1)
            }}
          />
        ))}
    </section>
  )
}
