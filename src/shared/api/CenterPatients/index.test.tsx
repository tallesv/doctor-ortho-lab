import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import { api, ApiError } from '@/client/api'
import {
  lookupPersonByCpf,
  useCenterClinicQuery,
  useCenterPatientsQuery,
  useCreateCenterPatientMutation,
  useUpdateCenterPatientMutation,
} from './index'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/client/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/client/api')>()),
  api: vi.fn(),
}))
vi.mock('@/hooks/auth', () => ({ useAuth: () => ({ user: { uid: 'fb' } }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const mockedApi = vi.mocked(api)

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
  return { Wrapper, invalidate }
}

describe('CenterPatients api', () => {
  beforeEach(() => {
    mockedApi.mockReset()
    vi.mocked(toast.success).mockClear()
    vi.mocked(toast.error).mockClear()
  })

  it('picks the clinic with the lowest id', async () => {
    mockedApi.mockResolvedValue([{ id: 12, name: 'b' }, { id: 7, name: 'a' }])
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => useCenterClinicQuery(), { wrapper: Wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(mockedApi).toHaveBeenCalledWith('/clinics?acting_user_firebase_id=fb')
    expect(result.current.data).toMatchObject({ id: '7' })
  })

  it('resolves null when the account has no clinic', async () => {
    mockedApi.mockResolvedValue([])
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => useCenterClinicQuery(), { wrapper: Wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBeNull()
  })

  it('resolves null when the backend has no /clinics route (404)', async () => {
    mockedApi.mockRejectedValue(new ApiError(404, 'nf'))
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => useCenterClinicQuery(), { wrapper: Wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBeNull()
  })

  it('lists patients with the search term', async () => {
    mockedApi.mockResolvedValue([{ id: 1, name: 'Maria', patient_phones: [] }])
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => useCenterPatientsQuery('7', 'mar ia'), { wrapper: Wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(mockedApi).toHaveBeenCalledWith(
      '/clinics/7/patients?acting_user_firebase_id=fb&q=mar+ia',
    )
    expect(result.current.data?.[0]).toMatchObject({ id: '1', patientPhones: [] })
  })

  it('create posts { center: true, patient } and invalidates the list', async () => {
    mockedApi.mockResolvedValue({ id: 5, name: 'Maria' })
    const { Wrapper, invalidate } = createWrapper()
    const { result } = renderHook(() => useCreateCenterPatientMutation('7'), { wrapper: Wrapper })
    result.current.mutate({ name: 'Maria', requesting_dentist_id: 3 })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(mockedApi).toHaveBeenCalledWith('/clinics/7/patients?acting_user_firebase_id=fb', {
      method: 'POST',
      body: JSON.stringify({ center: true, patient: { name: 'Maria', requesting_dentist_id: 3 } }),
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['centerPatients', '7'] })
    expect(toast.success).toHaveBeenCalledWith('Paciente cadastrado')
  })

  it('update puts to /patients/:id', async () => {
    mockedApi.mockResolvedValue({ id: 5, clinic_id: 7, name: 'Maria' })
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => useUpdateCenterPatientMutation('5'), { wrapper: Wrapper })
    result.current.mutate({ name: 'Maria' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(mockedApi).toHaveBeenCalledWith('/patients/5?acting_user_firebase_id=fb', {
      method: 'PUT',
      body: JSON.stringify({ center: true, patient: { name: 'Maria' } }),
    })
    expect(toast.success).toHaveBeenCalledWith('Paciente atualizado')
  })

  it('shows the API errors in the toast on a 422', async () => {
    mockedApi.mockRejectedValue(new ApiError(422, 'x', { errors: ['CPF inválido', 'Nome em branco'] }))
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => useCreateCenterPatientMutation('7'), { wrapper: Wrapper })
    result.current.mutate({ name: '' })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(toast.error).toHaveBeenCalledWith('CPF inválido, Nome em branco')
  })

  describe('lookupPersonByCpf', () => {
    it('returns the camelCased person', async () => {
      mockedApi.mockResolvedValue({ id: 4, name: 'M', patient_phones: [], patient_ids_in_my_clinics: [2] })
      const person = await lookupPersonByCpf('529.982.247-25', '2000-01-02', 'fb')
      expect(mockedApi).toHaveBeenCalledWith(
        '/people/lookup?cpf=529.982.247-25&birthdate=2000-01-02&acting_user_firebase_id=fb',
      )
      expect(person).toMatchObject({ id: '4', patientIdsInMyClinics: [2] })
    })

    it('scopes the lookup to the form clinic when given', async () => {
      mockedApi.mockResolvedValue({ id: 4, name: 'M', patient_phones: [], patient_ids_in_my_clinics: [] })
      await lookupPersonByCpf('52998224725', '2000-01-02', 'fb', '9')
      expect(mockedApi).toHaveBeenCalledWith(
        '/people/lookup?cpf=52998224725&birthdate=2000-01-02&acting_user_firebase_id=fb&clinic_id=9',
      )
    })

    it('returns null on 404', async () => {
      mockedApi.mockRejectedValue(new ApiError(404, 'nf'))
      expect(await lookupPersonByCpf('52998224725', '2000-01-02', 'fb')).toBeNull()
    })

    it('rethrows other errors', async () => {
      mockedApi.mockRejectedValue(new ApiError(500, 'boom'))
      await expect(lookupPersonByCpf('52998224725', '2000-01-02', 'fb')).rejects.toThrow('boom')
    })
  })
})
