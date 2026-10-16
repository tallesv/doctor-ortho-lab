export type NotificationEvent = 'created' | 'answered'

export interface NotificationItem {
  id: string
  event: NotificationEvent
  createdAt: string
  read: boolean
  branch: {
    id: string
    name: string
  }
  serviceOrder: {
    id: string
    orderNumber: string
    patientName: string
    status: string
  }
}

export interface NotificationsResponse {
  unreadCount: number
  /** Não lidas por filial, indexado pelo id da filial — alimenta o destaque no seletor. */
  unreadByBranch: Record<string, number>
  /** Não lidas por OS, indexado pelo id da OS — alimenta o destaque na linha da tabela. */
  unreadByServiceOrder: Record<string, number>
  notifications: NotificationItem[]
}
