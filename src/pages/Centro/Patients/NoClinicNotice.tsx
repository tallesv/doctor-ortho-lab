import { useTranslation } from 'react-i18next'

export default function NoClinicNotice() {
  const { t } = useTranslation('patients')
  return (
    <div className="rounded-lg border border-dashed border-gray-300 px-6 py-16 text-center text-sm text-gray-600 dark:border-gray-700 dark:text-gray-400">
      {t('noClinic')}
    </div>
  )
}
