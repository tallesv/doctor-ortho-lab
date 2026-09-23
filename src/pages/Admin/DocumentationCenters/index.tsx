import { useState } from 'react'
import { Eye } from 'lucide-react'
import Table from '@/components/Table'
import { useDocumentationCentersQuery } from '@/shared/api/Users/useDocumentationCentersQuery'
import { formatDateTime } from '@/utils/formatDateTime'
import DocumentationCenterDetailsModal from './DocumentationCenterDetailsModal'
import type { RealUser } from '@/@types'

export default function AdminDocumentationCentersPage() {
  const { data: documentationCenters, isLoading, isError } = useDocumentationCentersQuery()
  const [selectedCenter, setSelectedCenter] = useState<RealUser | null>(null)

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
          Centros de Documentação
        </h1>
      </div>

      <Table<RealUser>
        columns={[
          {
            header: 'Nome',
            cell: (center) => center.name,
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'E-mail',
            cell: (center) => center.email,
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Criado em',
            cell: (center) => (center.createdAt ? formatDateTime(center.createdAt) : '—'),
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Créditos',
            cell: (center) => String(center.creditAmount ?? 0),
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Ações',
            cell: (center) => (
              <button
                type="button"
                onClick={() => setSelectedCenter(center)}
                aria-label={`Ver detalhes de ${center.name}`}
                className="cursor-pointer rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-700 dark:hover:text-gray-300"
              >
                <Eye size={16} />
              </button>
            ),
          },
        ]}
        data={documentationCenters}
        getRowKey={(center) => center.id}
        isLoading={isLoading}
        isError={isError}
        errorText="Não foi possível carregar os centros de documentação."
        emptyText="Nenhum centro de documentação encontrado."
      />

      <DocumentationCenterDetailsModal
        center={selectedCenter}
        onClose={() => setSelectedCenter(null)}
      />
    </div>
  )
}
