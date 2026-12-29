import {
  Button,
  Menu,
  Tag,
  IconChevronLeftOutlineRegular,
  IconChevronRightOutlineRegular,
  StateDot,
  IconChevronDownOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { pageNumbers } from '@/client/utils/pagination'
import type { PaginationProps, PageSummaryProps } from '@/types/ui/common'

export function PageSummary({
  page,
  pages,
  first,
  last,
  count,
  label,
  loading,
  change,
  clear,
  message,
}: PageSummaryProps) {
  return (
    <div className="page-summary">
      <div role="status" className="page-count">
        {loading ? (
          <>
            <StateDot state="ongoing" />
            正在读取{label}…
          </>
        ) : (
          <>
            <span>{count}</span>
            {pages > 1 && (
              <span>
                显示 {first === last ? first : first + '–' + last} · 第 {page} /{' '}
                {pages} 页
              </span>
            )}
          </>
        )}
        {clear && (
          <Button size="sm" onClick={clear}>
            清空筛选
          </Button>
        )}
      </div>
      {message && <Tag tone="success">{message}</Tag>}
      {!loading && pages > 1 && (
        <div className="page-buttons">
          <Button
            size="sm"
            aria-label={'上一页' + label}
            disabled={page === 1}
            icon={<IconChevronLeftOutlineRegular />}
            onClick={() => change(page - 1)}
          />
          <Button
            size="sm"
            aria-label={'下一页' + label}
            disabled={page === pages}
            icon={<IconChevronRightOutlineRegular />}
            onClick={() => change(page + 1)}
          />
        </div>
      )}
    </div>
  )
}

export function Pagination({
  label,
  unit,
  page,
  pages,
  size,
  change,
  resize,
}: PaginationProps) {
  const [open, setOpen] = useState(false)
  return (
    <nav aria-label={label + '分页'} className="list-pagination">
      <Menu
        portal
        open={open}
        anchor={
          <Button
            size="sm"
            variant="outline"
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            每页 {size} {unit}
            <IconChevronDownOutlineRegular size={14} />
          </Button>
        }
        items={[10, 20, 50].map((n) => ({
          id: String(n),
          label: '每页 ' + n + ' ' + unit,
        }))}
        selectedId={String(size)}
        onClose={() => setOpen(false)}
        onSelect={(value) => {
          setOpen(false)
          resize(Number(value))
        }}
      />
      <div className="page-buttons">
        <Button
          size="sm"
          disabled={page === 1}
          onClick={() => change(page - 1)}
        >
          上一页
        </Button>
        {pageNumbers(page, pages).map((n) => (
          <Button
            key={n}
            className="page-number"
            size="sm"
            variant={page === n ? 'primary' : 'ghost'}
            aria-current={page === n ? 'page' : undefined}
            aria-label={'第 ' + n + ' 页'}
            onClick={() => change(n)}
          >
            {n}
          </Button>
        ))}
        <span className="page-position">
          {page} / {pages}
        </span>
        <Button
          size="sm"
          disabled={page === pages}
          onClick={() => change(page + 1)}
        >
          下一页
        </Button>
      </div>
    </nav>
  )
}
