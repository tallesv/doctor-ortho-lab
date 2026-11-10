import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api } from '@/client/api'
import i18n from '@/config/i18n'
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
      toast.success(i18n.t('users.preRegistered'))
    },
    onError: () => {
      toast.error(i18n.t('users.preRegisterFailed'))
    },
  })
}
