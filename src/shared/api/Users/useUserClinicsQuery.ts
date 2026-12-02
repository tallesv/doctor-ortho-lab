import { useQuery } from '@tanstack/react-query'
import { api } from '@/client/api'
import { useAuth } from '@/hooks/auth'
import { keysToCamelCase } from '@/shared/api/caseTransform'
import { withActor } from '@/shared/api/CenterPatients'
import type { UserClinic } from '@/@types'

/** Clínicas em que o dentista atua (a pessoal vem primeiro). */
export function useUserClinicsQuery(userId?: string) {
  const actor = useAuth().user?.uid
  return useQuery({
    queryKey: ['userClinics', userId],
    enabled: Boolean(actor && userId),
    queryFn: async () => {
      const data = await api<unknown>(withActor(`/users/${userId}/clinics`, actor))
      return keysToCamelCase<UserClinic[]>(data)
    },
  })
}
