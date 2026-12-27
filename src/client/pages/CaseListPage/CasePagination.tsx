import {
  Button,
  Menu,
  IconChevronDownOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { pageNumbers } from '@/client/utils/pagination'
import type { CasePaginationProps } from '@/types/ui/cases'

export function CasePagination({
  page,
  pages,
  size,
  change,
  resize,
}: CasePaginationProps) {
  const [open, setOpen] = useState(false)
  return (
    <nav aria-label="用例分页" className="case-pagination">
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
            每页 {size} 条<IconChevronDownOutlineRegular size={14} />
          </Button>
        }
        items={[10, 20, 50].map((n) => ({
          id: String(n),
          label: '每页 ' + n + ' 条',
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
