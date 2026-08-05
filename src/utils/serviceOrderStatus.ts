import type { ServiceOrderStatus } from '@/@types'

// Center-facing simplification: the Center only ever distinguishes "sent" from
// "answered", so the intermediate `em_analise` state is folded into "Enviado".
export function getCenterStatusLabel(status: ServiceOrderStatus): 'Enviado' | 'Respondido' {
  return status === 'concluida' ? 'Respondido' : 'Enviado'
}

const ADMIN_STATUS_LABEL: Record<ServiceOrderStatus, string> = {
  aguardando_analise: 'Aguardando análise',
  em_analise: 'Em análise',
  concluida: 'Concluída',
}

// Admin-facing: the real 3-state status. Admin must be able to tell an order
// nobody has picked up yet from one that is actively being analyzed.
export function getAdminStatusLabel(status: ServiceOrderStatus): string {
  return ADMIN_STATUS_LABEL[status]
}
