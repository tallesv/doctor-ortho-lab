import { useQuery } from '@tanstack/react-query'
import { api } from '@/client/api'
import { keysToCamelCase } from '@/shared/api/caseTransform'

interface UserCredit {
  creditAmount: number | null
  discount: number | null
}

// Same endpoint src/hooks/auth.tsx already calls for role resolution — this
// is an independent, separate fetch (not threaded through auth context),
// matching this codebase's "one hook per concern" convention.
export function useUserCreditQuery(firebaseId: string | undefined) {
  return useQuery({
    queryKey: ['user-credit', firebaseId],
    queryFn: async () => {
      const data = await api<unknown>(`/users/${firebaseId}`)
      return keysToCamelCase<UserCredit>(data)
    },
    enabled: Boolean(firebaseId),
  })
}
