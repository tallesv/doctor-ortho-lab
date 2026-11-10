import type { RealServiceOrderStatus } from '@/@types'
import i18n from '@/config/i18n'

export function getRealStatusLabel(status: RealServiceOrderStatus): string {
  return i18n.t(`common:status.${status}`)
}
