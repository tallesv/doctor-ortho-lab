import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/client/api'

export interface UpdateUserCreditInput {
  firebaseId: string
  creditAmount: number
}

// Silent — no toast. One step inside the New Service Order form's larger
// submit flow, which owns its own success/error messaging (same precedent
// as useFileUpload/useCreatePatientMutation). No dedicated spend endpoint
// exists — this sends the client-computed absolute new value, matching
// doctor-ortho's own accepted approach for the same field.
export function useUpdateUserCreditMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ firebaseId, creditAmount }: UpdateUserCreditInput) =>
      api(`/users/${firebaseId}`, {
        method: 'PATCH',
        body: JSON.stringify({ credit_amount: creditAmount }),
      }),
    onSuccess: (_data, { firebaseId }) => {
      queryClient.invalidateQueries({ queryKey: ['user-credit', firebaseId] })
    },
  })
}
