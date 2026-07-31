import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api } from '@/client/api'
import type { User } from '@/@types'

export interface PreRegisterUserInput {
  email: string
  dateOfBirth: string
}

export function useUserPreRegisterMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: PreRegisterUserInput) =>
      api<User>('/users', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      toast.success('Ortodontista pré-cadastrado com sucesso.')
    },
    onError: () => {
      toast.error('Não foi possível pré-cadastrar o ortodontista.')
    },
  })
}
