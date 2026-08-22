import { Link } from 'react-router'
import { useAuth } from '@/hooks/auth'
import Table from '@/components/Table'
import { realServiceOrdersByUserHooks } from '@/shared/api/RealServiceOrders'
import { formatDateOnly } from '@/utils/formatDateOnly'
import { ServiceOrderStatusBadge, ServiceOrderNumberBadge } from '@/components/ServiceOrderBadges'
import type { RealServiceOrder } from '@/@types'

export default function OrtoReportsPage() {
  const { user } = useAuth()
  const hasUid = Boolean(user?.uid)
  const {
    data: serviceOrders,
    isLoading,
    isError,
  } = realServiceOrdersByUserHooks.useList(
    hasUid ? { firebaseId: user!.uid } : undefined,
    { enabled: hasUid },
  )
  const rows = hasUid ? serviceOrders : []

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
          Meus Relatórios
        </h1>
      </div>

      <Table<RealServiceOrder>
        columns={[
          {
            header: 'Filial',
            cell: (os) => os.branch.name,
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Ordem de Serviço',
            cell: (os) => <ServiceOrderNumberBadge orderNumber={os.orderNumber} />,
          },
          {
            header: 'Recebido em',
            cell: (os) => formatDateOnly(os.requestDate),
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Status',
            cell: (os) => <ServiceOrderStatusBadge status={os.status} />,
          },
          {
            header: '',
            cell: (os) => (
              <Link
                to={`/orto/${os.id}`}
                className="text-sm font-medium text-sky-600 hover:underline dark:text-sky-400"
              >
                Ver
              </Link>
            ),
          },
        ]}
        data={rows}
        getRowKey={(os) => os.id}
        isLoading={isLoading}
        isError={isError}
        errorText="Não foi possível carregar os relatórios."
        emptyText="Nenhum relatório encontrado."
      />
    </div>
  )
}
