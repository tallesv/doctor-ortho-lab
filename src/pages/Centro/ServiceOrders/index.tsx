import { Link, useSearchParams } from 'react-router'
import { useAuth } from '@/hooks/auth'
import { branchHooks } from '@/shared/api/Branches'
import { realServiceOrdersByBranchHooks } from '@/shared/api/RealServiceOrders'
import { useUserCreditQuery } from '@/shared/api/Users/useUserCreditQuery'
import {
  useNotificationsQuery,
  useMarkNotificationsReadMutation,
} from '@/shared/api/Notifications'
import { formatDateOnly } from '@/utils/formatDateOnly'
import Table, { type TableSort } from '@/components/Table'
import UpdatedDot from '@/components/UpdatedDot'
import { ServiceOrderStatusBadge, ServiceOrderNumberBadge } from '@/components/ServiceOrderBadges'
import { cn } from '@/utils/cn'
import type { RealServiceOrder } from '@/@types'

const SORT_KEYS = ['orderNumber', 'orthodontist', 'requestDate', 'status']
const DEFAULT_SORT: TableSort = { key: 'requestDate', direction: 'desc' }

function parseSort(searchParams: URLSearchParams): TableSort {
  const key = searchParams.get('sortBy')
  const direction = searchParams.get('sortOrder')
  if (!SORT_KEYS.includes(key ?? '') || (direction !== 'asc' && direction !== 'desc')) {
    return DEFAULT_SORT
  }
  return { key: key as TableSort['key'], direction }
}

export default function CentroServiceOrdersPage() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const { data: branches, isError: isBranchesError } = branchHooks.useList(
    user?.uid ? { firebaseId: user.uid } : undefined,
  )
  const { data: userCredit } = useUserCreditQuery(user?.uid)
  const { data: notifications } = useNotificationsQuery(user?.uid)
  const markBranchNotificationsRead = useMarkNotificationsReadMutation(user?.uid)

  const unreadByBranch = notifications?.unreadByBranch ?? {}
  const unreadByServiceOrder = notifications?.unreadByServiceOrder ?? {}

  const selectedBranchId = searchParams.get('branchId') ?? undefined
  const sort = parseSort(searchParams)

  function handleSortChange(nextSort: TableSort) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      next.set('sortBy', nextSort.key)
      next.set('sortOrder', nextSort.direction)
      return next
    })
  }

  const {
    data: serviceOrders,
    isLoading,
    isError,
  } = realServiceOrdersByBranchHooks.useList(
    selectedBranchId ? { branchId: selectedBranchId } : undefined,
    { enabled: Boolean(selectedBranchId) },
  )

  function handleBranchSelect(branchId: string) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      next.set('branchId', branchId)
      return next
    })
    // Abrir a filial conta como ter visto as novidades dela: o destaque e a
    // parcela correspondente do sininho somem juntos.
    if (unreadByBranch[branchId]) {
      markBranchNotificationsRead.mutate(branchId)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Ordens de Serviço</h1>

      <div className="rounded-lg border border-gray-200 bg-white px-4 py-3 dark:border-gray-700 dark:bg-gray-800">
        <p className="text-sm text-gray-600 dark:text-gray-400">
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

      <div>
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-xs font-semibold tracking-wide text-gray-700 dark:text-gray-300">
            FILIAIS
          </span>
          <span className="text-xs text-gray-500 dark:text-gray-400">
            Selecione uma filial para ver e criar suas ordens de serviço.
          </span>
        </div>

        <div className="mt-2 flex flex-wrap gap-3">
          {branches?.map((branch) => {
            const isSelected = branch.id === selectedBranchId
            const unread = unreadByBranch[branch.id] ?? 0
            return (
              <button
                key={branch.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => handleBranchSelect(branch.id)}
                className={cn(
                  'relative min-w-[180px] cursor-pointer rounded-lg border px-5 py-4 text-left text-base font-semibold transition-colors',
                  isSelected
                    ? 'border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300'
                    : 'border-gray-200 bg-white text-gray-900 hover:border-gray-300 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 dark:hover:border-gray-600',
                  // Atualização na filial: a borda âmbar aparece mesmo para quem
                  // não distingue a cor do contador, que é só reforço.
                  unread > 0 && 'border-amber-400 dark:border-amber-500',
                )}
              >
                {branch.name}
                {unread > 0 && (
                  <span
                    aria-label={`${unread} ${unread === 1 ? 'novidade' : 'novidades'}`}
                    className="absolute -top-2 -right-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1.5 text-xs font-bold text-amber-950"
                  >
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {userCredit && (
        <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
          <span>
            Créditos disponíveis: <strong>{userCredit.creditAmount ?? 0}</strong>
          </span>
          <Link
            to="/centro/creditos"
            className="font-medium text-sky-600 hover:underline dark:text-sky-400"
          >
            Comprar créditos
          </Link>
        </div>
      )}

      {selectedBranchId && (
        <>
          <div className="flex justify-end">
            <Link
              to={`/centro/ordens-de-servico/nova?branchId=${selectedBranchId}`}
              className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600"
            >
              + Nova Ordem de Serviço
            </Link>
          </div>

          <Table<RealServiceOrder>
            columns={[
              {
                header: 'Ordem de Serviço',
                cell: (os) => (
                  <span className="flex items-center gap-2">
                    <UpdatedDot count={unreadByServiceOrder[os.id]} />
                    <ServiceOrderNumberBadge orderNumber={os.orderNumber} />
                  </span>
                ),
                sortKey: 'orderNumber',
                sortValue: (os) => os.orderNumber,
              },
              {
                header: 'Ortodontista',
                cell: (os) => os.orthodontist.name,
                cellClassName: 'text-gray-900 dark:text-gray-100',
                sortKey: 'orthodontist',
                sortValue: (os) => os.orthodontist.name,
              },
              {
                header: 'Enviado em',
                cell: (os) => formatDateOnly(os.requestDate),
                cellClassName: 'text-gray-900 dark:text-gray-100',
                sortKey: 'requestDate',
                sortValue: (os) => os.requestDate,
              },
              {
                header: 'Status',
                cell: (os) => <ServiceOrderStatusBadge status={os.status} />,
                sortKey: 'status',
                sortValue: (os) => os.status,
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
            sort={sort}
            onSortChange={handleSortChange}
          />
        </>
      )}

      {!selectedBranchId && (
        <div className="rounded-lg border border-dashed border-gray-300 px-6 py-16 text-center dark:border-gray-700">
          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
            Nenhuma filial selecionada
          </p>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Escolha uma das filiais acima para visualizar as ordens de serviço enviadas e criar
            novas solicitações.
          </p>
        </div>
      )}
    </div>
  )
}
