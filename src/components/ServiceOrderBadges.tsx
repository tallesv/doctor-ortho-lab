import type { RealServiceOrderStatus } from '@/@types'
import { getRealStatusLabel } from '@/utils/realServiceOrderStatus'
import { cn } from '@/utils/cn'

const STATUS_BADGE_CLASSNAME: Record<RealServiceOrderStatus, string> = {
  sent: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200',
  answered: 'bg-green-100 text-green-800 dark:bg-green-800 dark:text-green-200',
}

interface ServiceOrderStatusBadgeProps {
  status: RealServiceOrderStatus
}

export function ServiceOrderStatusBadge({ status }: ServiceOrderStatusBadgeProps) {
  return (
    <span
      className={cn('rounded-full px-2 py-1 text-xs font-medium', STATUS_BADGE_CLASSNAME[status])}
    >
      {getRealStatusLabel(status)}
    </span>
  )
}

interface ServiceOrderNumberBadgeProps {
  orderNumber: string
}

export function ServiceOrderNumberBadge({ orderNumber }: ServiceOrderNumberBadgeProps) {
  return (
    <span className="inline-flex items-center rounded-md border border-gray-200 bg-gray-50 px-2 py-1 font-mono text-xs font-medium text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300">
      {orderNumber}
    </span>
  )
}
