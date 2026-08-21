import type { RealServiceOrder } from '@/@types'
import { REPORT_FIELDS } from './reportFields'

interface ReportSectionProps {
  os: RealServiceOrder
}

export default function ReportSection({ os }: ReportSectionProps) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
        Relatório de Programação
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {REPORT_FIELDS.map(({ field, label }) => (
          <div key={field}>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              {label}
            </dt>
            <dd className="mt-1 text-sm">
              {os[field] ? (
                <a
                  href={os[field]!}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Ver arquivo: ${label}`}
                  className="text-sky-600 hover:underline dark:text-sky-400"
                >
                  Ver arquivo
                </a>
              ) : (
                <span className="text-gray-500 dark:text-gray-400">Aguardando envio</span>
              )}
            </dd>
          </div>
        ))}
      </div>
    </div>
  )
}
