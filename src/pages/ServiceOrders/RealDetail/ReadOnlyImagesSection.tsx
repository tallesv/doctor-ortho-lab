import { useTranslation } from 'react-i18next'
import type { RealServiceOrder } from '@/@types'
import { IMAGE_FIELDS } from '@/utils/imageFields'
import FileLink from '@/components/FileLink'

interface ReadOnlyImagesSectionProps {
  os: RealServiceOrder
}

export default function ReadOnlyImagesSection({ os }: ReadOnlyImagesSectionProps) {
  const { t } = useTranslation('serviceOrders')
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
        {t('images.title')}
      </h2>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2">
        {IMAGE_FIELDS.map(({ field, labelKey }) => (
          <div key={field}>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              {t(labelKey, { ns: 'common' })}
            </dt>
            <dd className="mt-1 text-sm">
              {os[field] ? (
                <FileLink
                  href={os[field]!}
                  aria-label={t('file.viewAria', {
                    label: t(labelKey, { ns: 'common' }),
                  })}
                >
                  {t('file.view')}
                </FileLink>
              ) : (
                <span className="text-gray-500 dark:text-gray-400">{t('awaitingUpload')}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
