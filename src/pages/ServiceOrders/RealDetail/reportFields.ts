import type { ParseKeys } from 'i18next'

export const REPORT_FIELDS: {
  field: 'reportSummaryUrl' | 'reportUrl'
  labelKey: ParseKeys<'serviceOrders'>
  /** Visible text of the file link (the label stays as the heading above it). */
  linkTextKey: ParseKeys<'serviceOrders'>
}[] = [
  {
    field: 'reportSummaryUrl',
    labelKey: 'reports.reportSummaryUrl.label',
    linkTextKey: 'reports.reportSummaryUrl.linkText',
  },
  {
    field: 'reportUrl',
    labelKey: 'reports.reportUrl.label',
    linkTextKey: 'reports.reportUrl.linkText',
  },
]

/**
 * Accessible name for a report link. Starts with the visible text (WCAG 2.5.3 "label in
 * name") and appends the report's label so screen-reader users know which report it is.
 */
export function reportLinkAriaLabel(linkText: string, label: string): string {
  return `${linkText} (${label})`
}
