import { getCurrentLanguage } from '@/config/i18n'
import { useTranslation } from 'react-i18next'
import Modal from '@/components/Modal'
import { branchHooks } from '@/shared/api/Branches'
import { useDocumentationCenterDetailsQuery } from '@/shared/api/Users/useDocumentationCenterDetailsQuery'
import type { RealUser } from '@/@types'

interface DocumentationCenterDetailsModalProps {
  center: RealUser | null
  onClose: () => void
}

function Field({ label, value }: { label: string; value: string }) {
  const { t } = useTranslation('admin')
  return (
    <div>
      <p className="text-sm font-medium text-gray-500 dark:text-gray-400">{label}</p>
      <p className="text-sm text-gray-900 dark:text-gray-300">{value || t('modal.notAvailable')}</p>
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
  const { t } = useTranslation(['admin', 'common', 'orthodontists'])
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
            <Field label={t('orthodontists:name')} value={center.name} />
            <Field label={t('orthodontists:email')} value={center.email} />
          </div>

          {isDetailsError && (
            <p className="text-sm text-red-600 dark:text-red-400">
              {t('modal.detailsError')}
            </p>
          )}
          {!isDetailsError && !isLoadingDetails && details && (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Field label={t('modal.creditBalance')} value={String(details.creditAmount ?? 0)} />
                <Field label={t('modal.specialty')} value={details.specialty} />
              </div>

              <div>
                <h3 className="mb-3 text-sm font-semibold text-gray-900 dark:text-gray-100">
                  {t('modal.address')}
                </h3>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Field label={t('modal.street')} value={details.street} />
                  <Field label={t('modal.number')} value={details.number} />
                  <Field label={t('modal.neighborhood')} value={details.neighborhood} />
                  <Field label={t('modal.city')} value={details.city} />
                  <Field label={t('modal.state')} value={details.state} />
                  <Field label={t('modal.postalCode')} value={formatPostalCode(details.postalCode)} />
                </div>
              </div>
            </>
          )}

          <div>
            <h3 className="mb-3 text-sm font-semibold text-gray-900 dark:text-gray-100">
              {t('common:nav.branches')}
            </h3>
            {isBranchesError && (
              <p className="text-sm text-red-600 dark:text-red-400">
                {t('modal.branchesError')}
              </p>
            )}
            {!isBranchesError && !isLoadingBranches && branches?.length === 0 && (
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {t('modal.noBranches')}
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
