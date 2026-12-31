import { useTranslation } from '@/client/i18n'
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
  const t = useTranslation()
  return (
    <div className="page-summary">
      <div role="status" className="page-count">
        {loading ? (
          <>
            <StateDot state="ongoing" />
            {t('pagination.load', { label })}
          </>
        ) : (
          <>
            <span>{count}</span>
            {pages > 1 && (
              <span>
                {t('pagination.show', {
                  range: first === last ? first : first + '–' + last,
                  page,
                  pages,
                })}
              </span>
            )}
          </>
        )}
        {clear && (
          <Button size="sm" onClick={clear}>
            {t('common.resetFilters')}
          </Button>
        )}
      </div>
      {message && <Tag tone="success">{message}</Tag>}
      {!loading && pages > 1 && (
        <div className="page-buttons">
          <Button
            size="sm"
            aria-label={t('pagination.prevLabel', { label })}
            disabled={page === 1}
            icon={<IconChevronLeftOutlineRegular />}
            onClick={() => change(page - 1)}
          />
          <Button
            size="sm"
            aria-label={t('pagination.nextLabel', { label })}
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
  const t = useTranslation()
  const [open, setOpen] = useState(false)
  const unitName = t(
    unit === 'batches' ? 'pagination.batches' : 'pagination.items',
  )
  return (
    <nav
      aria-label={t('pagination.label', { label })}
      className="list-pagination"
    >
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
            {t('pagination.size', {
              size,
              unit: unitName,
            })}
            <IconChevronDownOutlineRegular size={14} />
          </Button>
        }
        items={[10, 20, 50].map((n) => ({
          id: String(n),
          label: t('pagination.size', {
            size: n,
            unit: unitName,
          }),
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
          {t('pagination.previous')}
        </Button>
        {pageNumbers(page, pages).map((n) => (
          <Button
            key={n}
            className="page-number"
            size="sm"
            variant={page === n ? 'primary' : 'ghost'}
            aria-current={page === n ? 'page' : undefined}
            aria-label={t('pagination.page', { page: n })}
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
          {t('pagination.next')}
        </Button>
      </div>
    </nav>
  )
}
