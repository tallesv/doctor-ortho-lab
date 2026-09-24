import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/client/api'
import { keysToCamelCase } from '@/shared/api/caseTransform'
import type { CreditOrder, CreateCreditOrderInput } from '@/@types'

// Silent — no toast. A 201 response here does not mean the payment
// succeeded (PagSeguro can decline a card on an otherwise-successful HTTP
// request); the caller inspects the returned order's `status` and owns its
// own success/error messaging.
export function useCreateCreditOrderMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      firebaseId,
      quantity,
      value,
      cardHolder,
      cardTaxId,
      cardEncrypted,
    }: CreateCreditOrderInput) => {
      const data = await api<unknown>(`/users/${firebaseId}/orders`, {
        method: 'POST',
        body: JSON.stringify({
          order: {
            quantity,
            value,
            credit_card_name_holder: cardHolder,
            credit_card_tax_id: cardTaxId,
            envirionment: import.meta.env.DEV ? 'DEV' : 'PROD',
            card_encrypted: cardEncrypted,
          },
        }),
      })
      return keysToCamelCase<CreditOrder>(data)
    },
    onSuccess: (_data, { firebaseId }) => {
      queryClient.invalidateQueries({ queryKey: ['user-credit', firebaseId] })
      queryClient.invalidateQueries({ queryKey: ['credit-orders', firebaseId] })
    },
  })
}
