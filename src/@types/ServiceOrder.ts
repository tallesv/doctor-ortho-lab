export type ServiceOrderStatus = 'aguardando_analise' | 'em_analise' | 'concluida'

export interface ServiceOrder {
  id: string
  number: string
  branchId: string
  orthodontistId: string
  status: ServiceOrderStatus
  createdAt: string
  reportUrl?: string
}
