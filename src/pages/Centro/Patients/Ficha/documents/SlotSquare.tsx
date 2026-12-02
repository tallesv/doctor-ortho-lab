import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

interface Props {
  label: string
  starred?: boolean
  /** Cards already rendered for this slot and date. */
  children?: ReactNode
  hasFiles: boolean
  readOnly: boolean
  disabled: boolean
  busy: boolean
  accept: string | undefined
  onFiles: (files: File[]) => void
}

export default function SlotSquare({
  label,
  starred,
  children,
  hasFiles,
  readOnly,
  disabled,
  busy,
  accept,
  onFiles,
}: Props) {
  const { t } = useTranslation('patients')

  const fileInput = (
    <input
      type="file"
      multiple
      accept={accept}
      aria-label={label}
      disabled={disabled || busy}
      className="sr-only"
      onChange={(e) => {
        const files = Array.from(e.target.files ?? [])
        e.target.value = ''
        onFiles(files)
      }}
    />
  )
  const actionClass =
    'cursor-pointer rounded text-xs focus-within:ring-2 focus-within:ring-sky-500  font-medium text-sky-600 dark:text-sky-400 ' +
    (disabled || busy ? 'cursor-not-allowed opacity-50' : 'hover:underline')

  return (
    <section className="flex min-h-32 flex-col gap-2 rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-800">
      <h3 className="text-sm font-medium text-gray-900 dark:text-gray-100">
        {label}
        {starred && <span aria-hidden="true"> *</span>}
      </h3>
      {children}
      {!readOnly && (
        <label className={actionClass}>
          {busy ? t('documents.uploading') : hasFiles ? t('documents.add') : t('documents.upload')}
          {fileInput}
        </label>
      )}
      {readOnly && !hasFiles && <p className="text-xs text-gray-500 dark:text-gray-400">{t('documents.awaiting')}</p>}
    </section>
  )
}
