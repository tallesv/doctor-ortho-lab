import { getCurrentLanguage } from '@/config/i18n'

// Rails date-only fields (e.g. `request_date`) arrive as "YYYY-MM-DD" with
// no time component. `new Date('YYYY-MM-DD')` parses that as UTC midnight,
// which can render as the PREVIOUS day in timezones behind UTC (e.g.
// Brazil). Appending a local-midnight time avoids that shift, since both
// the parse and the format below then use the same local timezone.
export function formatDateOnly(dateOnly: string): string {
  return new Date(`${dateOnly}T00:00:00`).toLocaleDateString(getCurrentLanguage())
}
