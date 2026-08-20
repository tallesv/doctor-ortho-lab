import type { ChangeEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAuth } from '@/hooks/auth'
import { branchHooks } from '@/shared/api/Branches'
import { realServiceOrdersByBranchHooks } from '@/shared/api/RealServiceOrders'
import { getRealStatusLabel } from '@/utils/realServiceOrderStatus'
import { formatDateOnly } from '@/utils/formatDateOnly'
import Table from '@/components/Table'
import type { RealServiceOrder } from '@/@types'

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
  } = realServiceOrdersByBranchHooks.useList(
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

      <Table<RealServiceOrder>
        columns={[
          {
            header: 'Ordem de Serviço',
            cell: (os) => os.orderNumber,
            cellClassName: 'font-mono text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Ortodontista',
            cell: (os) => os.orthodontist.name,
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Enviado em',
            cell: (os) => formatDateOnly(os.requestDate),
            cellClassName: 'text-gray-900 dark:text-gray-100',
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
                to={`/centro/ordens-de-servico/${os.id}`}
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
        emptyText="Nenhuma ordem de serviço enviada para esta filial."
      />
    </div>
  )
}
