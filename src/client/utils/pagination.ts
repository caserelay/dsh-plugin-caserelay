export function paginate<T>(
  items: readonly T[],
  requested: number,
  size: number,
) {
  const pages = Math.max(1, Math.ceil(items.length / size))
  const page = Math.min(Math.max(1, requested), pages)
  const start = (page - 1) * size
  const rows = items.slice(start, start + size)
  return {
    page,
    pages,
    rows,
    first: rows.length ? start + 1 : 0,
    last: start + rows.length,
  }
}

export function pageNumbers(page: number, pages: number) {
  const start = Math.max(1, Math.min(page - 2, pages - 4))
  return Array.from({ length: Math.min(5, pages) }, (_, i) => start + i)
}
