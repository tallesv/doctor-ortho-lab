import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/client/api'
import { keysToCamelCase } from '@/shared/api/caseTransform'
import type { NotificationsResponse } from '@/@types'

export const notificationKeys = {
  all: ['notifications'] as const,
  list: (firebaseId: string | undefined) => ['notifications', firebaseId] as const,
}

/**
 * O backend decide o que cada usuário enxerga a partir do firebaseId
 * (admin e ortodontista veem tudo, centro vê as próprias filiais), então o
 * sininho não repete nenhuma regra de papel aqui.
 *
 * Não há push: a lista é refeita a cada minuto e ao voltar o foco para a aba,
 * suficiente para um aviso que não é tempo real.
 */
export function useNotificationsQuery(firebaseId: string | undefined) {
  return useQuery({
    queryKey: notificationKeys.list(firebaseId),
    queryFn: async () => {
      const data = await api<unknown>(`/users/${firebaseId}/notifications`)
      return keysToCamelCase<NotificationsResponse>(data)
    },
    enabled: Boolean(firebaseId),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  })
}

export function useMarkNotificationReadMutation(firebaseId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (notificationId: string) =>
      api<void>(`/users/${firebaseId}/notifications/${notificationId}/read`, { method: 'PATCH' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.list(firebaseId) })
    },
    // Sem toast: marcar como lida é efeito colateral de abrir o sininho, não
    // uma ação que o usuário pediu, e falhar só significa que o aviso continua.
  })
}

/** Sem branchId marca tudo; com branchId marca só aquela filial. */
export function useMarkNotificationsReadMutation(firebaseId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (branchId?: string) =>
      api<void>(`/users/${firebaseId}/notifications/read_all`, {
        method: 'POST',
        body: JSON.stringify(branchId ? { branch_id: branchId } : {}),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.list(firebaseId) })
    },
  })
}
