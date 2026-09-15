import { useQuery } from '@tanstack/react-query'
import { api } from '@/client/api'
import { keysToCamelCase } from '@/shared/api/caseTransform'
import type { RealPatient } from '@/@types'

// Mirrors doctor-ortho's own `usePatientsQuery` (a sibling frontend against
// the same Rails backend) — patients are scoped to (owned by) a user, keyed
// by their Firebase id, same as branches/service orders elsewhere here.
export function usePatientsQuery(firebaseId: string | undefined) {
  return useQuery({
    queryKey: ['patients', firebaseId],
    queryFn: async () => {
      const data = await api<unknown>(`/users/${firebaseId}/patients`)
      return keysToCamelCase<RealPatient[]>(data)
    },
    enabled: Boolean(firebaseId),
  })
}
