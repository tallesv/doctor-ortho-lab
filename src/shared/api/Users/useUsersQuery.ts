import { useQuery } from '@tanstack/react-query'
import { api } from '@/client/api'
import type { User } from '@/@types'

interface UseUsersQueryParams {
  email?: string
  cpf?: string
}

export function useUsersQuery(params: UseUsersQueryParams = {}) {
  return useQuery({
    queryKey: ['users', params],
    queryFn: () => {
      const searchParams = new URLSearchParams(params as Record<string, string>)
      return api<User[]>(`/users?${searchParams.toString()}`)
    },
  })
}
