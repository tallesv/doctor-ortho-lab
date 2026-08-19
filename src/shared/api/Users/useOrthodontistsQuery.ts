import { useQuery } from '@tanstack/react-query'
import { api } from '@/client/api'
import { keysToCamelCase } from '@/shared/api/caseTransform'
import type { RealUser } from '@/@types'

interface RawUser {
  id: number
  name: string
  email: string
  firebase_id: string
  admin: boolean
  user_type: string
}

// GET /users doesn't return a bare array — it's wrapped in a summary
// envelope alongside credit-related counts this hook doesn't need.
interface UsersListResponse {
  total_users: number
  users_with_credit: number
  users: RawUser[]
}

// GET /users returns every user in the system regardless of query params —
// there is no server-side filter. This fetches the full list once and
// filters to orthodontists (user_type: 'dentist') client-side. The cache
// key stays the unfiltered resource name so a future consumer needing the
// raw list could reuse this same cached fetch.
export function useOrthodontistsQuery() {
  return useQuery({
    queryKey: ['users'],
    queryFn: async () => {
      const response = await api<UsersListResponse>('/users')
      return keysToCamelCase<RealUser[]>(response.users)
    },
    select: (users) => users.filter((user) => user.userType === 'dentist'),
  })
}
