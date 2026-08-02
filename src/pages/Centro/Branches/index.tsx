import { useState } from 'react'
import { branchHooks } from '@/shared/api/Branches'
import NewBranchModal from './NewBranchModal'

export default function CentroBranchesPage() {
  const [isModalOpen, setModalOpen] = useState(false)
  const { data: branches, isLoading, isError } = branchHooks.useList()

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Filiais</h1>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600"
        >
          + Filial
        </button>
      </div>

      <div className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 dark:bg-gray-800">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Nome
              </th>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Cidade
              </th>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Estado
              </th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={3} className="px-4 py-6 text-center text-gray-500 dark:text-gray-400">
                  Carregando...
                </td>
              </tr>
            )}
            {!isLoading && isError && (
              <tr>
                <td colSpan={3} className="px-4 py-6 text-center text-red-600 dark:text-red-400">
                  Não foi possível carregar as filiais.
                </td>
              </tr>
            )}
            {!isLoading && !isError && branches?.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-6 text-center text-gray-500 dark:text-gray-400">
                  Nenhuma filial cadastrada.
                </td>
              </tr>
            )}
            {branches?.map((branch) => (
              <tr key={branch.id} className="border-t border-gray-200 dark:border-gray-700">
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">{branch.name}</td>
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">{branch.city}</td>
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">{branch.state}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <NewBranchModal open={isModalOpen} onClose={() => setModalOpen(false)} />
    </div>
  )
}
