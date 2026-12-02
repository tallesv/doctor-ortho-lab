import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Bell, FilePlus2, CheckCircle2 } from 'lucide-react'
import { useAuth } from '@/hooks/auth'
import {
  useNotificationsQuery,
  useMarkNotificationReadMutation,
  useMarkNotificationsReadMutation,
} from '@/shared/api/Notifications'
import { formatDateOnly } from '@/utils/formatDateOnly'
import { formatDateTime } from '@/utils/formatDateTime'
import { cn } from '@/utils/cn'
import type { NotificationEvent, NotificationItem } from '@/@types'

const EVENT_LABEL = {
  created: 'notifications.created',
  answered: 'notifications.answered',
  evaluation_requested: 'notifications.evaluationRequested',
  evaluation_answered: 'notifications.evaluationAnswered',
} as const satisfies Record<NotificationEvent, string>
const isAnswered = (event: NotificationEvent) => event === 'answered' || event === 'evaluation_answered'

export default function NotificationBell() {
  const { t } = useTranslation()
  const { user, role } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)

  const { data } = useNotificationsQuery(user?.uid)
  const markRead = useMarkNotificationReadMutation(user?.uid)
  const markAllRead = useMarkNotificationsReadMutation(user?.uid)

  const unreadCount = data?.unreadCount ?? 0
  const notifications = data?.notifications ?? []

  useEffect(() => {
    if (!open) return

    function handleClickOutside(event: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  function handleOpenNotification(notification: NotificationItem) {
    if (!notification.read) markRead.mutate(notification.id)
    setOpen(false)
    const evaluation = notification.labEvaluation
    if (!notification.serviceOrder) {
      // Avaliação do LAB: o centro abre a Documentação da ficha na data; o admin abre a avaliação.
      if (evaluation && role === 'documentation_center') {
        navigate(`/centro/pacientes/${evaluation.patientId}?data=${evaluation.takenOn}`)
      } else if (evaluation && role === 'admin') {
        navigate(`/admin/avaliacoes/${evaluation.id}`)
      }
      return
    }
    // Admin e Centro leem a mesma OS por rotas diferentes.
    const basePath = role === 'admin' ? '/admin/relatorios' : '/centro/ordens-de-servico'
    navigate(`${basePath}/${notification.serviceOrder.id}`)
  }

  return (
    <div ref={panelRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={
          unreadCount > 0 ? t('notifications.ariaUnread', { count: unreadCount }) : t('notifications.title')
        }
        aria-expanded={open}
        aria-haspopup="menu"
        className="relative cursor-pointer rounded-md p-2 text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700"
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-sky-500 px-1 text-[10px] font-semibold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-11 z-10 w-80 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-lg dark:border-gray-700 dark:bg-gray-800"
        >
          <div className="flex items-center justify-between border-b border-gray-200 px-3 py-2 dark:border-gray-700">
            <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">
              {t('notifications.title')}
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllRead.mutate(undefined)}
                className="cursor-pointer text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
              >
                {t('notifications.markAllRead')}
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-gray-500 dark:text-gray-400">
              {t('notifications.empty')}
            </p>
          ) : (
            <ul className="max-h-96 overflow-y-auto">
              {notifications.map((notification) => (
                <li key={notification.id}>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleOpenNotification(notification)}
                    className={cn(
                      'flex w-full cursor-pointer items-start gap-3 border-b border-gray-100 px-3 py-3 text-left hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-700/50',
                      !notification.read && 'bg-sky-50/60 dark:bg-sky-950/30',
                    )}
                  >
                    <span
                      className={cn(
                        'mt-0.5 shrink-0',
                        isAnswered(notification.event)
                          ? 'text-emerald-500'
                          : 'text-sky-500',
                      )}
                    >
                      {isAnswered(notification.event) ? (
                        <CheckCircle2 size={16} />
                      ) : (
                        <FilePlus2 size={16} />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-gray-900 dark:text-gray-100">
                        {t(EVENT_LABEL[notification.event])}
                      </span>
                      <span className="block truncate text-xs text-gray-600 dark:text-gray-300">
                        {notification.serviceOrder
                          ? `${notification.serviceOrder.orderNumber} · ${notification.serviceOrder.patientName}`
                          : notification.labEvaluation
                            ? `${notification.labEvaluation.patientName} · ${formatDateOnly(notification.labEvaluation.takenOn)}`
                            : null}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-gray-500 dark:text-gray-400">
                        {notification.branch ? `${notification.branch.name} · ` : ''}
                        {formatDateTime(notification.createdAt)}
                      </span>
                    </span>
                    {!notification.read && (
                      <span
                        aria-hidden="true"
                        className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-sky-500"
                      />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
