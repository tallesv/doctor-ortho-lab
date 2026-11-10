import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '@/hooks/auth'
import { useUserCreditQuery } from '@/shared/api/Users/useUserCreditQuery'
import { useCreditOrdersQuery } from '@/shared/api/CreditOrders/useCreditOrdersQuery'
import Table from '@/components/Table'
import Button from '@/components/Button'
import { formatDateTime } from '@/utils/formatDateTime'
import BuyCreditsModal from './BuyCreditsModal'
import { CreditOrderStatusBadge } from './CreditOrderStatusBadge'
import type { CreditOrder } from '@/@types'
import { formatBRL } from '@/utils/formatCurrency'

export default function CentroCreditsPage() {
  const { t } = useTranslation('credits')
  const { user } = useAuth()
  const [isModalOpen, setModalOpen] = useState(false)
  const { data: userCredit, isError: isCreditError } = useUserCreditQuery(user?.uid)
  const {
    data: orders,
    isLoading: isLoadingOrders,
    isError: isOrdersError,
  } = useCreditOrdersQuery(user?.uid)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{t('title')}</h1>
        <Button type="button" onClick={() => setModalOpen(true)}>
          {t('buy')}
        </Button>
      </div>

      {isCreditError ? (
        <p className="text-sm text-red-600 dark:text-red-400">
          {t('balanceError')}
        </p>
      ) : (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
          {t('available')} <strong>{userCredit?.creditAmount ?? 0}</strong>
        </div>
      )}

      <Table<CreditOrder>
        columns={[
          {
            header: t('columns.date'),
            cell: (order) => formatDateTime(order.createdAt),
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: t('columns.quantity'),
            cell: (order) => order.quantity,
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: t('columns.value'),
            cell: (order) => formatBRL(Number(order.value)),
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: t('columns.status'),
            cell: (order) => <CreditOrderStatusBadge status={order.status} />,
          },
        ]}
        data={orders}
        getRowKey={(order) => order.id}
        isLoading={isLoadingOrders}
        isError={isOrdersError}
        errorText={t('historyError')}
        emptyText={t('empty')}
      />

      <BuyCreditsModal open={isModalOpen} onClose={() => setModalOpen(false)} />
    </div>
  )
}
