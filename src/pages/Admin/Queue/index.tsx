import { Link } from 'react-router'
import Table from '@/components/Table'
import { realServiceOrdersHooks } from '@/shared/api/RealServiceOrders'
import { getRealStatusLabel } from '@/utils/realServiceOrderStatus'
import type { RealServiceOrder } from '@/@types'

export default function AdminQueuePage() {
  const { data: serviceOrders, isLoading, isError } = realServiceOrdersHooks.useList()

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
          Fila de Solicitações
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
            header: 'Ortodontista',
            cell: (os) => os.orthodontist.name,
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Ordem de Serviço',
            cell: (os) => os.orderNumber,
            cellClassName: 'font-mono text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Status',
            cell: (os) => (
              <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                {getRealStatusLabel(os.status)}
              </span>
            ),
          },
          {
            header: '',
            cell: (os) => (
              <Link
                to={`/admin/relatorios/${os.id}`}
                className="text-sm font-medium text-sky-600 hover:underline dark:text-sky-400"
              >
                Ver
              </Link>
            ),
          },
        ]}
        data={serviceOrders}
        getRowKey={(os) => os.id}
        isLoading={isLoading}
        isError={isError}
        errorText="Não foi possível carregar as ordens de serviço."
        emptyText="Nenhuma ordem de serviço encontrada."
      />
    </div>
  )
}
