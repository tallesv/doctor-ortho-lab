import { Link } from 'react-router'
import { serviceOrderHooks } from '@/shared/api/ServiceOrders'
import { getAdminStatusLabel } from '@/utils/serviceOrderStatus'

export default function AdminQueuePage() {
  const { data: serviceOrders, isLoading, isError } = serviceOrderHooks.useList()

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
          Fila de Solicitações
        </h1>
      </div>

      <div className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 dark:bg-gray-800">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Centro
              </th>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Filial
              </th>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Ortodontista
              </th>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Ordem de Serviço
              </th>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Status
              </th>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300" />
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-gray-500 dark:text-gray-400">
                  Carregando...
                </td>
              </tr>
            )}
            {!isLoading && isError && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-red-600 dark:text-red-400">
                  Não foi possível carregar as ordens de serviço.
                </td>
              </tr>
            )}
            {!isLoading && !isError && serviceOrders?.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-gray-500 dark:text-gray-400">
                  Nenhuma ordem de serviço encontrada.
                </td>
              </tr>
            )}
            {serviceOrders?.map((os) => (
              <tr key={os.id} className="border-t border-gray-200 dark:border-gray-700">
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">
                  {os.documentationCenterName}
                </td>
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">{os.branchName}</td>
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">
                  {os.orthodontistName}
                </td>
                <td className="px-4 py-2 font-mono text-gray-900 dark:text-gray-100">
                  {os.number}
                </td>
                <td className="px-4 py-2">
                  <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                    {getAdminStatusLabel(os.status)}
                  </span>
                </td>
                <td className="px-4 py-2">
                  <Link
                    to={`/admin/relatorios/${os.id}`}
                    className="text-sm font-medium text-sky-600 hover:underline dark:text-sky-400"
                  >
                    Ver
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
