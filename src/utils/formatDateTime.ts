import { getCurrentLanguage } from '@/config/i18n'

// Fixed to America/Sao_Paulo so the display is consistent for every viewer
// regardless of the machine's local timezone (unlike formatDateOnly, this
// formats real timestamps with a time-of-day component, e.g. `created_at`).
export function formatDateTime(dateTime: string): string {
  return new Date(dateTime).toLocaleString(getCurrentLanguage(), {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
