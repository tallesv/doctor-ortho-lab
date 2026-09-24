import { useQuery } from '@tanstack/react-query'
import { api } from '@/client/api'
import { keysToCamelCase } from '@/shared/api/caseTransform'
import type { CreditOrder } from '@/@types'

export function useCreditOrdersQuery(firebaseId: string | undefined) {
  return useQuery({
    queryKey: ['credit-orders', firebaseId],
    queryFn: async () => {
      const data = await api<unknown>(`/users/${firebaseId}/orders`)
      return keysToCamelCase<CreditOrder[]>(data)
    },
    enabled: Boolean(firebaseId),
  })
}
