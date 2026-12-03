export type NotificationEvent = 'created' | 'answered' | 'evaluation_requested' | 'evaluation_answered'

export interface NotificationItem {
  id: string
  event: NotificationEvent
  createdAt: string
  read: boolean
  /** null on LAB evaluation notifications. */
  branch: {
    id: string
    name: string
  } | null
  /** null on LAB evaluation notifications. */
  serviceOrder: {
    id: string
    orderNumber: string
    patientName: string
    status: string
  } | null
  /** Set only on `evaluation_*` events. */
  labEvaluation: {
    id: string
    patientId: string
    patientName: string
    /** YYYY-MM-DD */
    takenOn: string
  } | null
}

export interface NotificationsResponse {
  unreadCount: number
  /** Não lidas por filial, indexado pelo id da filial — alimenta o destaque no seletor. */
  unreadByBranch: Record<string, number>
  /** Não lidas por OS, indexado pelo id da OS — alimenta o destaque na linha da tabela. */
  unreadByServiceOrder: Record<string, number>
  notifications: NotificationItem[]
}
