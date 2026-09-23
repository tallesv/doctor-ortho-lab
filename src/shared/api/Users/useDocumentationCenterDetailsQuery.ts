import { useQuery } from '@tanstack/react-query'
import { api } from '@/client/api'
import { keysToCamelCase } from '@/shared/api/caseTransform'

interface DocumentationCenterDetails {
  creditAmount: number | null
  specialty: string
  street: string
  number: string
  neighborhood: string
  city: string
  state: string
  postalCode: string
}

// Same GET /users/:firebaseId endpoint useUserCreditQuery already calls, but
// a separate hook/query key: this one is only for the admin's read-only
// details view, and pulling in extra fields here shouldn't affect the
// narrower credit-check/deduction flow that hook already serves.
export function useDocumentationCenterDetailsQuery(firebaseId: string | undefined) {
  return useQuery({
    queryKey: ['documentation-center-details', firebaseId],
    queryFn: async () => {
      const data = await api<unknown>(`/users/${firebaseId}`)
      return keysToCamelCase<DocumentationCenterDetails>(data)
    },
    enabled: Boolean(firebaseId),
  })
}
