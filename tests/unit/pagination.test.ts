import { test } from 'node:test'
import assert from 'node:assert/strict'
import { paginate, pageNumbers } from '@/client/utils/pagination'

test('pagination covers every matching case once and clamps stale pages', () => {
  const items = Array.from({ length: 21 }, (_, i) => i + 1)
  const pages = [1, 2, 3].map((n) => paginate(items, n, 10))
  assert.deepEqual(
    pages.flatMap((p) => p.rows),
    items,
  )
  assert.deepEqual(pages[2], {
    page: 3,
    pages: 3,
    first: 21,
    last: 21,
    rows: [21],
  })
  assert.deepEqual(
    paginate(
      items.filter((n) => n > 19),
      3,
      10,
    ).rows,
    [20, 21],
  )
  assert.equal(paginate(items, 3, 20).page, 2)
  assert.equal(paginate(items, 1, 50).pages, 1)
  assert.deepEqual(paginate([], 1, 10), {
    page: 1,
    pages: 1,
    first: 0,
    last: 0,
    rows: [],
  })
})
test('limit page buttons for large collections', () => {
  assert.deepEqual(pageNumbers(1, 3), [1, 2, 3])
  assert.deepEqual(pageNumbers(45, 90), [43, 44, 45, 46, 47])
  assert.deepEqual(pageNumbers(90, 90), [86, 87, 88, 89, 90])
})
