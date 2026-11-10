import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft } from 'lucide-react'
import { cn } from '@/utils/cn'

interface BackLinkProps {
  to: string
  className?: string
}

/**
 * "Voltar" navigation link styled like the `secondary` Button variant. Uses a fixed target
 * (not `navigate(-1)`) so it still works when the page was opened from a shared link or a
 * new tab.
 */
export default function BackLink({ to, className }: BackLinkProps) {
  const { t } = useTranslation()
  return (
    <Link
      to={to}
      className={cn(
        'inline-flex items-center justify-center gap-2 self-start rounded-lg border border-gray-300 bg-transparent px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-100 dark:focus-visible:ring-offset-gray-900',
        className,
      )}
    >
      <ArrowLeft size={16} aria-hidden="true" />
      {t('back')}
    </Link>
  )
}
