import { useTranslation } from 'react-i18next'
import { Loader2 } from 'lucide-react'
import Wordmark from '@/components/Wordmark'

export default function FullPageLoader() {
  const { t } = useTranslation()
  return (
    <div
      role="status"
      aria-label={t('loadingStatus')}
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gray-100 dark:bg-gray-900"
    >
      <Wordmark size="lg" className="flex-col" />
      <Loader2 className="animate-spin text-gray-400 dark:text-gray-500" size={24} />
    </div>
  )
}
