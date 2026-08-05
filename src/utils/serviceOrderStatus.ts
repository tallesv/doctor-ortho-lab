import type { ServiceOrderStatus } from '@/@types'

export function getCenterStatusLabel(status: ServiceOrderStatus): 'Enviado' | 'Respondido' {
  return status === 'concluida' ? 'Respondido' : 'Enviado'
}
