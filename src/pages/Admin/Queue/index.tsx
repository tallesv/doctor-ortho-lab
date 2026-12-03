import { Link, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import Table, { type TableSort } from '@/components/Table'
import { realServiceOrdersHooks } from '@/shared/api/RealServiceOrders'
import { ServiceOrderStatusBadge, ServiceOrderNumberBadge } from '@/components/ServiceOrderBadges'
import { formatDateTime } from '@/utils/formatDateTime'
import EvaluationsTable from '@/pages/Admin/Evaluations/EvaluationsTable'
import { cn } from '@/utils/cn'
import UpdatedDot from '@/components/UpdatedDot'
import { useNotificationsQuery } from '@/shared/api/Notifications'
import { useAuth } from '@/hooks/auth'
import type { RealServiceOrder } from '@/@types'

const SORT_KEYS = ['branch', 'orthodontist', 'orderNumber', 'status', 'createdAt', 'updatedAt']
const DEFAULT_SORT: TableSort = { key: 'updatedAt', direction: 'desc' }

function parseSort(searchParams: URLSearchParams): TableSort {
  const key = searchParams.get('sortBy')
  const direction = searchParams.get('sortOrder')
  if (!SORT_KEYS.includes(key ?? '') || (direction !== 'asc' && direction !== 'desc')) {
    return DEFAULT_SORT
  }
  return { key: key as TableSort['key'], direction }
}

function parsePage(searchParams: URLSearchParams): number {
  const page = Number(searchParams.get('page'))
  return Number.isInteger(page) && page > 0 ? page : 1
}

function ServiceOrdersQueue() {
  const { t } = useTranslation(['admin', 'serviceOrders', 'branches'])
  const { data: serviceOrders, isLoading, isError } = realServiceOrdersHooks.useList()
  const { user } = useAuth()
  const { data: notifications } = useNotificationsQuery(user?.uid)
  const unreadByServiceOrder = notifications?.unreadByServiceOrder ?? {}
  const [searchParams, setSearchParams] = useSearchParams()
  const sort = parseSort(searchParams)
  const page = parsePage(searchParams)

  function handleSortChange(nextSort: TableSort) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      next.set('sortBy', nextSort.key)
      next.set('sortOrder', nextSort.direction)
      next.set('page', '1')
      return next
    })
  }

  function handlePageChange(nextPage: number) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      next.set('page', String(nextPage))
      return next
    })
  }

  return (
    <Table<RealServiceOrder>
      columns={[
        {
          header: t('queue.branch'),
          cell: (os) => (
            <span className="flex items-center gap-2">
              <UpdatedDot count={unreadByServiceOrder[os.id]} />
              {os.branch.name}
            </span>
          ),
          cellClassName: 'text-gray-900 dark:text-gray-100',
          sortKey: 'branch',
          sortValue: (os) => os.branch.name,
        },
        {
          header: t('serviceOrders:list.columns.orthodontist'),
          cell: (os) => os.orthodontist.name,
          cellClassName: 'text-gray-900 dark:text-gray-100',
          sortKey: 'orthodontist',
          sortValue: (os) => os.orthodontist.name,
        },
        {
          header: t('serviceOrders:list.columns.order'),
          cell: (os) => <ServiceOrderNumberBadge orderNumber={os.orderNumber} />,
          sortKey: 'orderNumber',
          sortValue: (os) => os.orderNumber,
        },
        {
          header: t('serviceOrders:list.columns.status'),
          cell: (os) => <ServiceOrderStatusBadge status={os.status} />,
          sortKey: 'status',
          sortValue: (os) => os.status,
        },
        {
          header: t('branches:columns.createdAt'),
          cell: (os) => formatDateTime(os.createdAt),
          cellClassName: 'text-gray-900 dark:text-gray-100',
          sortKey: 'createdAt',
          sortValue: (os) => new Date(os.createdAt),
        },
        {
          header: t('queue.updatedAt'),
          cell: (os) => formatDateTime(os.updatedAt),
          cellClassName: 'text-gray-900 dark:text-gray-100',
          sortKey: 'updatedAt',
          sortValue: (os) => new Date(os.updatedAt),
        },
        {
          header: '',
          cell: (os) => (
            <Link
              to={`/admin/relatorios/${os.id}`}
              className="text-sm font-medium text-sky-600 hover:underline dark:text-sky-400"
            >
              {t('serviceOrders:list.view')}
            </Link>
          ),
        },
      ]}
      data={serviceOrders}
      getRowKey={(os) => os.id}
      isLoading={isLoading}
      isError={isError}
      errorText={t('queue.loadError')}
      emptyText={t('queue.empty')}
      sort={sort}
      onSortChange={handleSortChange}
      page={page}
      onPageChange={handlePageChange}
    />
  )
}

const TABS = ['evaluations', 'service-orders'] as const

export default function AdminQueuePage() {
  const { t } = useTranslation(['admin', 'common'])
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = searchParams.get('tab') === 'service-orders' ? 'service-orders' : 'evaluations'

  function selectTab(next: (typeof TABS)[number]) {
    // Ordenação e página são da tabela de OS; trocar de aba começa do zero.
    setSearchParams(next === 'evaluations' ? {} : { tab: next })
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
          {t('common:nav.queue')}
        </h1>
      </div>

      <div role="tablist" className="flex gap-1 border-b border-gray-200 dark:border-gray-700">
        {TABS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => selectTab(id)}
            className={cn(
              'cursor-pointer border-b-2 px-4 py-2 text-sm font-medium',
              tab === id
                ? 'border-sky-500 text-sky-600 dark:text-sky-400'
                : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200',
            )}
          >
            {t(id === 'evaluations' ? 'queue.tabs.evaluations' : 'queue.tabs.serviceOrders')}
          </button>
        ))}
      </div>

      {tab === 'evaluations' ? <EvaluationsTable /> : <ServiceOrdersQueue />}
    </div>
  )
}
