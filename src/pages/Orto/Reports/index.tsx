import { Link } from 'react-router'
import { useAuth } from '@/hooks/auth'
import { serviceOrderHooks } from '@/shared/api/ServiceOrders'
import { getCenterStatusLabel } from '@/utils/serviceOrderStatus'

export default function OrtoReportsPage() {
  const { user } = useAuth()
  const hasEmail = Boolean(user?.email)
  const {
    data: serviceOrders,
    isLoading,
    isError,
  } = serviceOrderHooks.useList(
    hasEmail ? { orthodontistEmail: user!.email as string } : undefined,
    { enabled: hasEmail },
  )
  const rows = hasEmail ? serviceOrders : []

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
          Meus Relatórios
        </h1>
      </div>

      <div className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 dark:bg-gray-800">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Centro de Documentação
              </th>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Ordem de Serviço
              </th>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Recebido em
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
                <td colSpan={5} className="px-4 py-6 text-center text-gray-500 dark:text-gray-400">
                  Carregando...
                </td>
              </tr>
            )}
            {!isLoading && isError && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-red-600 dark:text-red-400">
                  Não foi possível carregar os relatórios.
                </td>
              </tr>
            )}
            {!isLoading && !isError && rows?.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-gray-500 dark:text-gray-400">
                  Nenhum relatório encontrado.
                </td>
              </tr>
            )}
            {rows?.map((os) => (
              <tr key={os.id} className="border-t border-gray-200 dark:border-gray-700">
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">
                  {os.documentationCenterName}
                </td>
                <td className="px-4 py-2 font-mono text-gray-900 dark:text-gray-100">
                  {os.number}
                </td>
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">
                  {new Date(os.createdAt).toLocaleDateString('pt-BR')}
                </td>
                <td className="px-4 py-2">
                  <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                    {getCenterStatusLabel(os.status)}
                  </span>
                </td>
                <td className="px-4 py-2">
                  <Link
                    to={`/orto/${os.id}`}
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
