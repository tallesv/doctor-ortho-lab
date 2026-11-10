import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/cn'

const STATUS_BADGE_CLASSNAME: Record<string, string> = {
  PAID: 'bg-green-100 text-green-800 dark:bg-green-800 dark:text-green-200',
  DECLINED: 'bg-red-100 text-red-800 dark:bg-red-800 dark:text-red-200',
}

interface CreditOrderStatusBadgeProps {
  status: string
}

export function CreditOrderStatusBadge({ status }: CreditOrderStatusBadgeProps) {
  const { t } = useTranslation('credits')
  return (
    <span
      className={cn(
        'rounded-full px-2 py-1 text-xs font-medium',
        STATUS_BADGE_CLASSNAME[status] ??
          'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200',
      )}
    >
      {t(`status.${status}`, { defaultValue: status })}
    </span>
  )
}
