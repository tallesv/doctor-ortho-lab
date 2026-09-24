import { useState } from 'react'
import { useAuth } from '@/hooks/auth'
import { useUserCreditQuery } from '@/shared/api/Users/useUserCreditQuery'
import { useCreditOrdersQuery } from '@/shared/api/CreditOrders/useCreditOrdersQuery'
import Table from '@/components/Table'
import Button from '@/components/Button'
import { formatDateTime } from '@/utils/formatDateTime'
import BuyCreditsModal from './BuyCreditsModal'
import { CreditOrderStatusBadge } from './CreditOrderStatusBadge'
import type { CreditOrder } from '@/@types'

const currencyFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export default function CentroCreditsPage() {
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
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Créditos</h1>
        <Button type="button" onClick={() => setModalOpen(true)}>
          Comprar Créditos
        </Button>
      </div>

      {isCreditError ? (
        <p className="text-sm text-red-600 dark:text-red-400">
          Não foi possível carregar o saldo de créditos.
        </p>
      ) : (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
          Créditos disponíveis: <strong>{userCredit?.creditAmount ?? 0}</strong>
        </div>
      )}

      <Table<CreditOrder>
        columns={[
          {
            header: 'Data',
            cell: (order) => formatDateTime(order.createdAt),
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Quantidade',
            cell: (order) => order.quantity,
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Valor',
            cell: (order) => currencyFormatter.format(Number(order.value)),
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Status',
            cell: (order) => <CreditOrderStatusBadge status={order.status} />,
          },
        ]}
        data={orders}
        getRowKey={(order) => order.id}
        isLoading={isLoadingOrders}
        isError={isOrdersError}
        errorText="Não foi possível carregar o histórico de compras."
        emptyText="Nenhuma compra realizada ainda."
      />

      <BuyCreditsModal open={isModalOpen} onClose={() => setModalOpen(false)} />
    </div>
  )
}
