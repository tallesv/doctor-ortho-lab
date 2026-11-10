import { getCurrentLanguage } from '@/config/i18n'
import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '@/hooks/auth'
import { branchHooks } from '@/shared/api/Branches'
import Button from '@/components/Button'
import Table from '@/components/Table'
import NewBranchModal from './NewBranchModal'
import EditBranchModal from './EditBranchModal'
import type { Branch } from '@/@types'

export default function CentroBranchesPage() {
  const { t } = useTranslation('branches')
  const { user } = useAuth()
  const [isModalOpen, setModalOpen] = useState(false)
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null)
  const {
    data: branches,
    isLoading,
    isError,
  } = branchHooks.useList(user?.uid ? { firebaseId: user.uid } : undefined)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{t('title')}</h1>
        <Button type="button" onClick={() => setModalOpen(true)}>
          {t('add')}
        </Button>
      </div>

      <Table<Branch>
        columns={[
          {
            header: t('columns.name'),
            cell: (branch) => branch.name,
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: t('columns.createdAt'),
            cell: (branch) => new Date(branch.createdAt).toLocaleDateString(getCurrentLanguage()),
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: t('columns.actions'),
            cell: (branch) => (
              <button
                type="button"
                onClick={() => setEditingBranch(branch)}
                aria-label={t('editAria', { name: branch.name })}
                className="cursor-pointer rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-700 dark:hover:text-gray-300"
              >
                <Pencil size={16} />
              </button>
            ),
          },
        ]}
        data={branches}
        getRowKey={(branch) => branch.id}
        isLoading={isLoading}
        isError={isError}
        errorText={t('loadError')}
        emptyText={t('empty')}
      />

      <NewBranchModal open={isModalOpen} onClose={() => setModalOpen(false)} />
      <EditBranchModal branch={editingBranch} onClose={() => setEditingBranch(null)} />
    </div>
  )
}
