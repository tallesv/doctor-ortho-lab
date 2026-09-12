import Table from '@/components/Table'
import { useDocumentationCentersQuery } from '@/shared/api/Users/useDocumentationCentersQuery'
import type { RealUser } from '@/@types'

export default function AdminDocumentationCentersPage() {
  const { data: documentationCenters, isLoading, isError } = useDocumentationCentersQuery()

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
        ]}
        data={documentationCenters}
        getRowKey={(center) => center.id}
        isLoading={isLoading}
        isError={isError}
        errorText="Não foi possível carregar os centros de documentação."
        emptyText="Nenhum centro de documentação encontrado."
      />
    </div>
  )
}
