import { useTranslation } from 'react-i18next'
import Placeholder from '@/components/Placeholder'

export default function AdminReportsPage() {
  const { t } = useTranslation('admin')
  return <Placeholder title={t('reportsTitle')} />
}
