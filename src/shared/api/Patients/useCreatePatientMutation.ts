import { useMutation } from '@tanstack/react-query'
import { api } from '@/client/api'
import { keysToCamelCase, keysToSnakeCase } from '@/shared/api/caseTransform'
import type { RealPatient } from '@/@types'

export interface CreatePatientInput {
  firebaseId: string
  name: string
  age: number
  gender: string
}

// Silent — no toast, no cache invalidation. This is one step inside the New
// Service Order form's larger submit flow, which owns its own success/error
// messaging (same precedent as useFileUpload).
export function useCreatePatientMutation() {
  return useMutation({
    mutationFn: async ({ firebaseId, name, age, gender }: CreatePatientInput) => {
      const data = await api<unknown>(`/users/${firebaseId}/patients`, {
        method: 'POST',
        body: JSON.stringify(keysToSnakeCase({ name, age, gender })),
      })
      return keysToCamelCase<RealPatient>(data)
    },
  })
}
