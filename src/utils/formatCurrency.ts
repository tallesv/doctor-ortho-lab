import { getCurrentLanguage } from '@/config/i18n'

export function formatBRL(value: number): string {
  return new Intl.NumberFormat(getCurrentLanguage(), { style: 'currency', currency: 'BRL' }).format(value)
}
