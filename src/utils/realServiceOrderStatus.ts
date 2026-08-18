import type { RealServiceOrderStatus } from '@/@types'

const REAL_STATUS_LABEL: Record<RealServiceOrderStatus, string> = {
  sent: 'Enviado',
  answered: 'Respondido',
}

export function getRealStatusLabel(status: RealServiceOrderStatus): string {
  return REAL_STATUS_LABEL[status]
}
