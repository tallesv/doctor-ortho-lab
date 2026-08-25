import { IMAGE_FIELDS } from './imageFields'

export default function ReadOnlyImagesSection() {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Imagens</h2>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2">
        {IMAGE_FIELDS.map(({ field, label }) => (
          <div key={field}>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              {label}
            </dt>
            <dd className="mt-1 text-sm">
              <span className="text-gray-500 dark:text-gray-400">Aguardando envio</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
