import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { useAuth } from '@/hooks/auth'
import { getAccessiblePaths } from '@/layout/getAccessiblePaths'

export default function HomePage() {
  const { t } = useTranslation()
  const { role } = useAuth()
  const items = getAccessiblePaths(role)

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{t('home.title')}</h1>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const Icon = item.icon
          return (
            <Link
              key={item.path}
              to={item.path}
              className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white p-4 transition-colors hover:border-sky-500 dark:border-gray-700 dark:bg-gray-800 dark:hover:border-sky-500"
            >
              <Icon className="h-5 w-5 shrink-0 text-sky-500" />
              <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                {t(item.labelKey)}
              </span>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
