import { useQuery } from '@tanstack/react-query'
import { api } from '@/client/api'
import type { User } from '@/@types'

export interface UseUsersQueryParams {
  email?: string
  cpf?: string
}

export function useUsersQuery(params: UseUsersQueryParams = {}) {
  return useQuery({
    queryKey: ['users', params],
    queryFn: () => {
      const entries = Object.entries(params).filter(
        (entry): entry is [string, string] => entry[1] !== undefined,
      )
      const searchParams = new URLSearchParams(entries)
      return api<User[]>(`/users?${searchParams.toString()}`)
    },
    // This is an email/CPF lookup, not a listing: without a search term the
    // request would be a spurious full-table fetch on mount.
    enabled: Boolean(params.email || params.cpf),
  })
}
