import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, ApiError } from '@/client/api'
import i18n from '@/config/i18n'
import { useAuth } from '@/hooks/auth'
import { keysToCamelCase } from '@/shared/api/caseTransform'
import type { CenterPatient, PersonLookup } from '@/@types'

export const centerPatientKeys = {
  clinic: ['centerClinic'] as const,
  list: (clinicId: string | undefined, q?: string) => ['centerPatients', clinicId, q ?? ''] as const,
  listAll: (clinicId: string | undefined) => ['centerPatients', clinicId] as const,
  detail: (id: string | undefined) => ['centerPatient', id] as const,
}

export function withActor(path: string, actor: string | undefined, extra: Record<string, string> = {}) {
  const params = new URLSearchParams({ acting_user_firebase_id: actor ?? '', ...extra })
  return `${path}?${params.toString()}`
}

/** Clínica pessoal do centro: o backend já devolve só as do ator; vale a de menor id. */
export function useCenterClinicQuery() {
  const actor = useAuth().user?.uid
  return useQuery({
    queryKey: [...centerPatientKeys.clinic, actor],
    enabled: Boolean(actor),
    queryFn: async (): Promise<{ id: string } | null> => {
      let raw: unknown
      try {
        raw = await api<unknown>(withActor('/clinics', actor))
      } catch (error) {
        // backend without /clinics: same as an account with no clinic
        if (error instanceof ApiError && error.status === 404) return null
        throw error
      }
      const data = keysToCamelCase<{ id: string }[]>(raw)
      if (data.length === 0) return null
      return data.reduce((min, c) => (Number(c.id) < Number(min.id) ? c : min))
    },
  })
}

export function useCenterPatientsQuery(clinicId?: string, q?: string) {
  const actor = useAuth().user?.uid
  return useQuery({
    queryKey: centerPatientKeys.list(clinicId, q),
    enabled: Boolean(actor && clinicId),
    queryFn: async () => {
      const extra: Record<string, string> = q ? { q } : {}
      const data = await api<unknown>(withActor(`/clinics/${clinicId}/patients`, actor, extra))
      return keysToCamelCase<CenterPatient[]>(data)
    },
  })
}

export function useCenterPatientQuery(id?: string) {
  const actor = useAuth().user?.uid
  return useQuery({
    queryKey: centerPatientKeys.detail(id),
    enabled: Boolean(actor && id),
    queryFn: async () => {
      const data = await api<unknown>(withActor(`/patients/${id}`, actor))
      return keysToCamelCase<CenterPatient>(data)
    },
  })
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const errors = (error.body as { errors?: unknown } | undefined)?.errors
    if (Array.isArray(errors) && errors.length > 0) return errors.join(', ')
  }
  return i18n.t('patients:toast.saveFailed')
}

/** `patient` já em snake_case (ver `toPatientInput`). */
export function useCreateCenterPatientMutation(clinicId: string) {
  const actor = useAuth().user?.uid
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (patient: Record<string, unknown>) => {
      const data = await api<unknown>(withActor(`/clinics/${clinicId}/patients`, actor), {
        method: 'POST',
        body: JSON.stringify({ center: true, patient }),
      })
      return keysToCamelCase<CenterPatient>(data)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: centerPatientKeys.listAll(clinicId) })
      toast.success(i18n.t('patients:toast.created'))
    },
    onError: (error) => {
      toast.error(errorMessage(error))
    },
  })
}

export function useUpdateCenterPatientMutation(id: string) {
  const actor = useAuth().user?.uid
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (patient: Record<string, unknown>) => {
      const data = await api<unknown>(withActor(`/patients/${id}`, actor), {
        method: 'PUT',
        body: JSON.stringify({ center: true, patient }),
      })
      return keysToCamelCase<CenterPatient>(data)
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: centerPatientKeys.listAll(updated.clinicId) })
      queryClient.invalidateQueries({ queryKey: centerPatientKeys.detail(id) })
      toast.success(i18n.t('patients:toast.updated'))
    },
    onError: (error) => {
      toast.error(errorMessage(error))
    },
  })
}

/**
 * A API só devolve a pessoa quando o CPF e a data de nascimento (aaaa-mm-dd)
 * batem: só o CPF não basta. `clinicId` (a clínica do formulário) restringe
 * `patientIdsInMyClinics` à ficha dessa clínica: quem é de várias clínicas não
 * é barrado por uma ficha de outra.
 */
export async function lookupPersonByCpf(
  cpf: string,
  birthdate: string,
  actorFirebaseId: string,
  clinicId?: string,
): Promise<PersonLookup | null> {
  try {
    const clinic = clinicId ? `&clinic_id=${encodeURIComponent(clinicId)}` : ''
    const data = await api<unknown>(
      `/people/lookup?cpf=${encodeURIComponent(cpf)}&birthdate=${encodeURIComponent(birthdate)}&acting_user_firebase_id=${encodeURIComponent(actorFirebaseId)}${clinic}`,
    )
    return keysToCamelCase<PersonLookup>(data)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}
