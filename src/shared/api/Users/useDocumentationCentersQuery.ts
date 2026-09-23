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
  created_at: string
  credit_amount: number | null
}

// GET /users doesn't return a bare array — it's wrapped in a summary
// envelope alongside credit-related counts (used here to type the raw
// per-user credit_amount field the Documentation Centers list displays).
interface UsersListResponse {
  total_users: number
  users_with_credit: number
  users: RawUser[]
}

// GET /users returns every user in the system regardless of query params —
// there is no server-side filter, and no separate "documentation centers"
// endpoint exists. This fetches the full list once (same cache key as
// useOrthodontistsQuery, so the two share one request) and filters to
// documentation centers (user_type: 'documentation_center') client-side.
export function useDocumentationCentersQuery() {
  return useQuery({
    queryKey: ['users'],
    queryFn: async () => {
      const response = await api<UsersListResponse>('/users')
      return keysToCamelCase<RealUser[]>(response.users)
    },
    select: (users) => users.filter((user) => user.userType === 'documentation_center'),
  })
}
