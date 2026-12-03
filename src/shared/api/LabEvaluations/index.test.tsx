import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import { api, ApiError } from '@/client/api'
import {
  usePatientLabEvaluationsQuery,
  useRequestLabEvaluationMutation,
  useLabEvaluationsQuery,
  useLabEvaluationQuery,
  useUploadEvaluationReportMutation,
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

describe('LabEvaluations api', () => {
  beforeEach(() => {
    mockedApi.mockReset()
    vi.mocked(toast.success).mockClear()
    vi.mocked(toast.error).mockClear()
  })

  it('lists and camelizes', async () => {
    mockedApi.mockResolvedValue([{ id: 1, taken_on: '2026-11-20', status: 'requested', answered_at: null }])
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => usePatientLabEvaluationsQuery('5'), { wrapper: Wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(mockedApi.mock.calls[0][0]).toBe('/patients/5/lab_evaluations?acting_user_firebase_id=fb')
    expect(result.current.data?.[0].takenOn).toBe('2026-11-20')
  })

  it('requests with the wrapped body, invalidates evaluations and credit, toasts the integer balance', async () => {
    mockedApi.mockResolvedValue({ id: 1, taken_on: '2026-11-20', credit_amount: 41.0 })
    const { Wrapper, invalidate } = createWrapper()
    const { result } = renderHook(() => useRequestLabEvaluationMutation('5'), { wrapper: Wrapper })
    await act(() =>
      result.current.mutateAsync({ takenOn: '2026-11-20', dentition: 'permanent', opinion: 'orthodontic' }),
    )
    const [url, init] = mockedApi.mock.calls[0]
    expect(url).toBe('/patients/5/lab_evaluations?acting_user_firebase_id=fb')
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({
      lab_evaluation: { taken_on: '2026-11-20', dentition: 'permanent', opinion: 'orthodontic' },
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['labEvaluations', 'patient', '5'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['user-credit'] })
    expect(toast.success).toHaveBeenCalledWith('Avaliação solicitada. Créditos restantes: 41')
  })

  it('toasts the API error on failure', async () => {
    mockedApi.mockRejectedValue(new ApiError(422, 'x', { errors: ['Créditos insuficientes'] }))
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => useRequestLabEvaluationMutation('5'), { wrapper: Wrapper })
    await act(async () => {
      await result.current
        .mutateAsync({ takenOn: 'd', dentition: 'permanent', opinion: 'orthodontic' })
        .catch(() => {})
    })
    expect(toast.error).toHaveBeenCalledWith('Créditos insuficientes')
  })

  it('lists the LAB queue with the status filter', async () => {
    mockedApi.mockResolvedValue([{ id: 1, taken_on: '2026-11-20', documentation_center: { id: 2, name: 'C' } }])
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => useLabEvaluationsQuery('requested'), { wrapper: Wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(mockedApi.mock.calls[0][0]).toBe('/lab_evaluations?acting_user_firebase_id=fb&status=requested')
    expect(result.current.data?.[0].documentationCenter?.name).toBe('C')
  })

  it('omits status to list every evaluation', async () => {
    mockedApi.mockResolvedValue([])
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => useLabEvaluationsQuery(), { wrapper: Wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(mockedApi.mock.calls[0][0]).toBe('/lab_evaluations?acting_user_firebase_id=fb')
  })

  it('fetches one evaluation with its documents', async () => {
    mockedApi.mockResolvedValue({ id: 3, documents: [{ id: 1, taken_on: '2026-11-20', slot: 'panoramic' }] })
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => useLabEvaluationQuery('3'), { wrapper: Wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(mockedApi.mock.calls[0][0]).toBe('/lab_evaluations/3?acting_user_firebase_id=fb')
    expect(result.current.data?.documents[0].takenOn).toBe('2026-11-20')
  })

  it('uploads a report with the wrapped body and invalidates detail, queue and patient evaluations', async () => {
    mockedApi.mockResolvedValue({ report: { id: 1 }, evaluation: { id: 3, patient: { id: 5, name: 'P' } } })
    const { Wrapper, invalidate } = createWrapper()
    const { result } = renderHook(() => useUploadEvaluationReportMutation('3'), { wrapper: Wrapper })
    await act(() => result.current.mutateAsync({ slot: 'report_ortho_plan_diagnosis', url: 'https://x/a.pdf' }))
    const [url, init] = mockedApi.mock.calls[0]
    expect(url).toBe('/lab_evaluations/3/reports?acting_user_firebase_id=fb')
    expect((init as RequestInit).method).toBe('POST')
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({
      report: { slot: 'report_ortho_plan_diagnosis', url: 'https://x/a.pdf' },
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['labEvaluations', 'detail', '3'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['labEvaluations', 'queue'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['labEvaluations', 'patient', '5'] })
    expect(toast.success).toHaveBeenCalledWith('Relatório enviado')
  })

  it('toasts the API error when the report upload fails', async () => {
    mockedApi.mockRejectedValue(new ApiError(422, 'x', { errors: ['Posição inválida'] }))
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => useUploadEvaluationReportMutation('3'), { wrapper: Wrapper })
    await act(async () => {
      await result.current.mutateAsync({ slot: 'report_ortho_face', url: 'u' }).catch(() => {})
    })
    expect(toast.error).toHaveBeenCalledWith('Posição inválida')
  })

  it('does not reject when the response has no patient, and invalidates the patient prefix', async () => {
    mockedApi.mockResolvedValue({ report: { id: 1 }, evaluation: { id: 3 } })
    const { Wrapper, invalidate } = createWrapper()
    const { result } = renderHook(() => useUploadEvaluationReportMutation('3'), { wrapper: Wrapper })
    await act(() => result.current.mutateAsync({ slot: 'report_ortho_face', url: 'u' }))
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['labEvaluations', 'patient'] })
  })

  it('does not reject when invalidation throws after the API accepted the report', async () => {
    mockedApi.mockResolvedValue({ report: { id: 1 }, evaluation: { id: 3, patient: { id: 5 } } })
    const { Wrapper, invalidate } = createWrapper()
    invalidate.mockImplementation(() => {
      throw new Error('boom')
    })
    const { result } = renderHook(() => useUploadEvaluationReportMutation('3'), { wrapper: Wrapper })
    await act(() => result.current.mutateAsync({ slot: 'report_ortho_face', url: 'u' }))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
  })
})
