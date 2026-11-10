import { useTranslation } from 'react-i18next'

interface PlaceholderProps {
  title: string
  description?: string
}

export default function Placeholder({ title, description }: PlaceholderProps) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-gray-200 bg-white p-8 dark:border-gray-700 dark:bg-gray-800">
      <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{title}</h1>
      {description && <p className="text-sm text-gray-500 dark:text-gray-400">{description}</p>}
      <p className="text-sm text-gray-400 dark:text-gray-500">{t('underConstruction')}</p>
    </div>
  )
}
