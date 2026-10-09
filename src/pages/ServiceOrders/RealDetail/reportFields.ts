export const REPORT_FIELDS: {
  field: 'reportSummaryUrl' | 'reportUrl'
  label: string
  /** Visible text of the file link (the label stays as the heading above it). */
  linkText: string
}[] = [
  {
    field: 'reportSummaryUrl',
    label: 'Relatório do Sumário',
    linkText: 'Clique aqui para baixar o arquivo do relatório',
  },
  {
    field: 'reportUrl',
    label: 'Alternativa do Plano de Tratamento',
    linkText: 'Clique aqui para ver o plano alternativo',
  },
]

/**
 * Accessible name for a report link. Starts with the visible text (WCAG 2.5.3 "label in
 * name") and appends the report's label so screen-reader users know which report it is.
 */
export function reportLinkAriaLabel(linkText: string, label: string): string {
  return `${linkText} (${label})`
}
