import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowUp, ArrowDown, ArrowUpDown } from 'lucide-react'
import Button from '@/components/Button'
import { cn } from '@/utils/cn'

export interface TableSort {
  key: string
  direction: 'asc' | 'desc'
}

export interface TableColumn<T> {
  header: string
  cell: (row: T) => ReactNode
  cellClassName?: string
  sortKey?: string
  sortValue?: (row: T) => string | number | Date
}

interface TableProps<T> {
  columns: TableColumn<T>[]
  data: T[] | undefined
  getRowKey: (row: T) => string
  isLoading?: boolean
  isError?: boolean
  loadingText?: string
  errorText: string
  emptyText: string
  pageSize?: number
  /** Omit for an unsorted table; when a sortable column is present, pass both this and onSortChange. */
  sort?: TableSort | null
  onSortChange?: (sort: TableSort) => void
  /**
   * Omit for Table to own its own page state (e.g. resetting it to 1 when
   * `sort` changes). When provided, Table is fully controlled for paging —
   * pass both this and onPageChange, and reset `page` to 1 yourself if you
   * also control `sort` and want the usual reset-on-sort behavior.
   */
  page?: number
  onPageChange?: (page: number) => void
}

export default function Table<T>({
  columns,
  data,
  getRowKey,
  isLoading,
  isError,
  loadingText,
  errorText,
  emptyText,
  pageSize = 10,
  sort = null,
  onSortChange,
  page: controlledPage,
  onPageChange,
}: TableProps<T>) {
  const { t } = useTranslation()
  const isPageControlled = controlledPage !== undefined
  const [internalPage, setInternalPage] = useState(1)
  const page = isPageControlled ? controlledPage : internalPage

  function goToPage(next: number) {
    if (isPageControlled) {
      onPageChange?.(next)
    } else {
      setInternalPage(next)
    }
  }

  // Resetting page when `sort` changes during render (React's documented
  // pattern for adjusting state from a prop change) instead of an effect,
  // since setState-in-effect would cause an extra, avoidable render pass.
  // Only applies to Table's own (uncontrolled) page state — a caller that
  // controls `page` itself owns this reset (see the `page` prop doc above).
  const sortIdentity = sort ? `${sort.key}:${sort.direction}` : null
  const [prevSortIdentity, setPrevSortIdentity] = useState(sortIdentity)
  if (!isPageControlled && sortIdentity !== prevSortIdentity) {
    setPrevSortIdentity(sortIdentity)
    setInternalPage(1)
  } else if (isPageControlled && sortIdentity !== prevSortIdentity) {
    setPrevSortIdentity(sortIdentity)
  }

  function handleSort(column: TableColumn<T>) {
    if (!column.sortKey || !onSortChange) return
    if (sort?.key !== column.sortKey) {
      onSortChange({ key: column.sortKey, direction: 'asc' })
    } else {
      onSortChange({ key: column.sortKey, direction: sort.direction === 'asc' ? 'desc' : 'asc' })
    }
  }

  const sortedData = (() => {
    if (!data || !sort) return data
    const sortColumn = columns.find((column) => column.sortKey === sort.key)
    if (!sortColumn?.sortValue) return data
    const { sortValue } = sortColumn
    const direction = sort.direction === 'asc' ? 1 : -1
    return [...data].sort((a, b) => {
      const aValue = sortValue(a)
      const bValue = sortValue(b)
      if (aValue < bValue) return -1 * direction
      if (aValue > bValue) return 1 * direction
      return 0
    })
  })()

  const totalRows = sortedData?.length ?? 0
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize))
  const currentPage = Math.min(Math.max(page, 1), totalPages)
  const startIndex = (currentPage - 1) * pageSize
  const pageRows = sortedData ? sortedData.slice(startIndex, startIndex + pageSize) : []
  const rangeStart = totalRows === 0 ? 0 : startIndex + 1
  const rangeEnd = Math.min(startIndex + pageSize, totalRows)

  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 dark:bg-gray-800">
            <tr>
              {columns.map((column, index) => (
                <th
                  key={index}
                  scope="col"
                  className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300"
                >
                  {column.sortKey ? (
                    <button
                      type="button"
                      onClick={() => handleSort(column)}
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-gray-900 dark:hover:text-gray-100"
                    >
                      {column.header}
                      {sort?.key === column.sortKey ? (
                        sort.direction === 'asc' ? (
                          <ArrowUp className="h-3.5 w-3.5" />
                        ) : (
                          <ArrowDown className="h-3.5 w-3.5" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />
                      )}
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-6 text-center text-gray-500 dark:text-gray-400"
                >
                  {loadingText ?? t('loading')}
                </td>
              </tr>
            )}
            {!isLoading && isError && (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-6 text-center text-red-600 dark:text-red-400"
                >
                  {errorText}
                </td>
              </tr>
            )}
            {!isLoading && !isError && data && totalRows === 0 && (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-6 text-center text-gray-500 dark:text-gray-400"
                >
                  {emptyText}
                </td>
              </tr>
            )}
            {pageRows.map((row) => (
              <tr key={getRowKey(row)} className="border-t border-gray-200 dark:border-gray-700">
                {columns.map((column, index) => (
                  <td key={index} className={cn('px-4 py-2', column.cellClassName)}>
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-4 text-sm text-gray-600 dark:text-gray-400">
          <span>
            {t('table.showing', { start: rangeStart, end: rangeEnd, total: totalRows })}
          </span>
          <div className="flex items-center gap-3">
            <Button
              type="button"
              onClick={() => goToPage(Math.max(currentPage - 1, 1))}
              disabled={currentPage <= 1}
            >
              {t('table.previous')}
            </Button>
            <span>
              {t('table.pageOf', { page: currentPage, total: totalPages })}
            </span>
            <Button
              type="button"
              onClick={() => goToPage(Math.min(currentPage + 1, totalPages))}
              disabled={currentPage >= totalPages}
            >
              {t('table.next')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
