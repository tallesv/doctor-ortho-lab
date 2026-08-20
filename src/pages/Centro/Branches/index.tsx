import { useState } from 'react'
import { useAuth } from '@/hooks/auth'
import { branchHooks } from '@/shared/api/Branches'
import Button from '@/components/Button'
import Table from '@/components/Table'
import NewBranchModal from './NewBranchModal'
import type { Branch } from '@/@types'

export default function CentroBranchesPage() {
  const { user } = useAuth()
  const [isModalOpen, setModalOpen] = useState(false)
  const {
    data: branches,
    isLoading,
    isError,
  } = branchHooks.useList(user?.uid ? { firebaseId: user.uid } : undefined)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Filiais</h1>
        <Button type="button" onClick={() => setModalOpen(true)}>
          + Filial
        </Button>
      </div>

      <Table<Branch>
        columns={[
          {
            header: 'Nome',
            cell: (branch) => branch.name,
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
        ]}
        data={branches}
        getRowKey={(branch) => branch.id}
        isLoading={isLoading}
        isError={isError}
        errorText="Não foi possível carregar as filiais."
        emptyText="Nenhuma filial cadastrada."
      />

      <NewBranchModal open={isModalOpen} onClose={() => setModalOpen(false)} />
    </div>
  )
}
