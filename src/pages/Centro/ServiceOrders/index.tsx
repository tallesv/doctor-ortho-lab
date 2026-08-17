import type { ChangeEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAuth } from '@/hooks/auth'
import { branchHooks } from '@/shared/api/Branches'
import { serviceOrderHooks } from '@/shared/api/ServiceOrders'
import { getCenterStatusLabel } from '@/utils/serviceOrderStatus'

export default function CentroServiceOrdersPage() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const { data: branches, isError: isBranchesError } = branchHooks.useList(
    user?.uid ? { firebaseId: user.uid } : undefined,
  )

  const branchIdParam = searchParams.get('branchId')
  const selectedBranchId = branchIdParam ?? branches?.[0]?.id
  const selectedBranch = branches?.find((branch) => branch.id === selectedBranchId)

  const {
    data: serviceOrders,
    isLoading,
    isError,
  } = serviceOrderHooks.useList(
    selectedBranchId ? { branchId: selectedBranchId } : undefined,
    { enabled: Boolean(selectedBranchId) },
  )

  function handleBranchChange(event: ChangeEvent<HTMLSelectElement>) {
    setSearchParams({ branchId: event.target.value })
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
          Ordens de Serviço
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-gray-600 dark:text-gray-400">
          O assistente automático receberá a documentação e fornecerá uma segunda opinião sobre o
          diagnóstico, bem como sobre as possibilidades de abordagens e diagnósticos exclusivamente
          ortodônticos.
        </p>
      </div>

      {isBranchesError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          Não foi possível carregar as filiais.
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
          Filial:
          <select
            value={selectedBranchId ?? ''}
            onChange={handleBranchChange}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
          >
            {branches?.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        </label>

        <Link
          to={`/centro/ordens-de-servico/nova${selectedBranchId ? `?branchId=${selectedBranchId}` : ''}`}
          className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600"
        >
          + Nova Ordem de Serviço
        </Link>
      </div>

      {selectedBranch && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
          Créditos disponíveis: <strong>{selectedBranch.creditBalance}</strong>
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 dark:bg-gray-800">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Ordem de Serviço
              </th>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Ortodontista
              </th>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Enviado em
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
                  Não foi possível carregar as ordens de serviço.
                </td>
              </tr>
            )}
            {!isLoading && !isError && serviceOrders?.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-gray-500 dark:text-gray-400">
                  Nenhuma ordem de serviço enviada para esta filial.
                </td>
              </tr>
            )}
            {serviceOrders?.map((os) => (
              <tr key={os.id} className="border-t border-gray-200 dark:border-gray-700">
                <td className="px-4 py-2 font-mono text-gray-900 dark:text-gray-100">
                  {os.number}
                </td>
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">
                  {os.orthodontistName}
                </td>
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">
                  {new Date(os.createdAt).toLocaleDateString('pt-BR')}
                </td>
                <td className="px-4 py-2">
                  <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                    {getCenterStatusLabel(os.status)}
                  </span>
                  {os.adminChanged && (
                    <span className="ml-2 rounded-full bg-amber-100 px-2 py-1 text-xs font-medium text-amber-800 dark:bg-amber-900 dark:text-amber-300">
                      Não visualizado
                    </span>
                  )}
                </td>
                <td className="px-4 py-2">
                  <Link
                    to={`/centro/ordens-de-servico/${os.id}`}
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
