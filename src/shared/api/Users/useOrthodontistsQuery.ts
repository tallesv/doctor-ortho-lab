import { useQuery } from '@tanstack/react-query'
import { api } from '@/client/api'
import { keysToCamelCase } from '@/shared/api/caseTransform'
import type { RealUser } from '@/@types'

// GET /users returns every user in the system regardless of query params —
// there is no server-side filter. This fetches the full list once and
// filters to orthodontists (user_type: 'dentist') client-side. The cache
// key stays the unfiltered resource name so a future consumer needing the
// raw list could reuse this same cached fetch.
export function useOrthodontistsQuery() {
  return useQuery({
    queryKey: ['users'],
    queryFn: async () => {
      const data = await api<unknown>('/users')
      return keysToCamelCase<RealUser[]>(data)
    },
    select: (users) => users.filter((user) => user.userType === 'dentist'),
  })
}
