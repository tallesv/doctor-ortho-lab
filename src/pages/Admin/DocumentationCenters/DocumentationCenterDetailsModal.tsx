import { getCurrentLanguage } from '@/config/i18n'
import Modal from '@/components/Modal'
import { branchHooks } from '@/shared/api/Branches'
import { useDocumentationCenterDetailsQuery } from '@/shared/api/Users/useDocumentationCenterDetailsQuery'
import type { RealUser } from '@/@types'

interface DocumentationCenterDetailsModalProps {
  center: RealUser | null
  onClose: () => void
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-sm font-medium text-gray-500 dark:text-gray-400">{label}</p>
      <p className="text-sm text-gray-900 dark:text-gray-300">{value || 'N/A'}</p>
    </div>
  )
}

function formatPostalCode(postalCode: string): string {
  const cleaned = postalCode.replace(/\D/g, '')
  if (cleaned.length !== 8) return postalCode
  return cleaned.replace(/^(\d{5})(\d{3})$/, '$1-$2')
}

export default function DocumentationCenterDetailsModal({
  center,
  onClose,
}: DocumentationCenterDetailsModalProps) {
  const {
    data: details,
    isLoading: isLoadingDetails,
    isError: isDetailsError,
  } = useDocumentationCenterDetailsQuery(center?.firebaseId)
  const {
    data: branches,
    isLoading: isLoadingBranches,
    isError: isBranchesError,
  } = branchHooks.useList(
    center?.firebaseId ? { firebaseId: center.firebaseId } : undefined,
    { enabled: Boolean(center?.firebaseId) },
  )

  return (
    <Modal open={Boolean(center)} onClose={onClose} title={center?.name ?? ''} size="lg">
      {center && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="Nome" value={center.name} />
            <Field label="E-mail" value={center.email} />
          </div>

          {isDetailsError && (
            <p className="text-sm text-red-600 dark:text-red-400">
              Não foi possível carregar os dados do centro.
            </p>
          )}
          {!isDetailsError && !isLoadingDetails && details && (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Field label="Saldo de créditos" value={String(details.creditAmount ?? 0)} />
                <Field label="Especialidade" value={details.specialty} />
              </div>

              <div>
                <h3 className="mb-3 text-sm font-semibold text-gray-900 dark:text-gray-100">
                  Endereço
                </h3>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Field label="Rua" value={details.street} />
                  <Field label="Número" value={details.number} />
                  <Field label="Bairro" value={details.neighborhood} />
                  <Field label="Cidade" value={details.city} />
                  <Field label="Estado" value={details.state} />
                  <Field label="CEP" value={formatPostalCode(details.postalCode)} />
                </div>
              </div>
            </>
          )}

          <div>
            <h3 className="mb-3 text-sm font-semibold text-gray-900 dark:text-gray-100">
              Filiais
            </h3>
            {isBranchesError && (
              <p className="text-sm text-red-600 dark:text-red-400">
                Não foi possível carregar as filiais.
              </p>
            )}
            {!isBranchesError && !isLoadingBranches && branches?.length === 0 && (
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Nenhuma filial cadastrada.
              </p>
            )}
            {!isBranchesError && branches && branches.length > 0 && (
              <ul className="flex flex-col gap-2">
                {branches.map((branch) => (
                  <li
                    key={branch.id}
                    className="flex items-center justify-between rounded-md border border-gray-200 px-3 py-2 text-sm dark:border-gray-700"
                  >
                    <span className="text-gray-900 dark:text-gray-100">{branch.name}</span>
                    <span className="text-gray-500 dark:text-gray-400">
                      {new Date(branch.createdAt).toLocaleDateString(getCurrentLanguage())}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Modal>
  )
}
