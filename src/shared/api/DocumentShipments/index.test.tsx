import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import { api, ApiError } from '@/client/api'
import {
  useCreateDocumentShipmentMutation,
  useDeleteDocumentShipmentMutation,
  useDocumentShipmentsQuery,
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

describe('DocumentShipments api', () => {
  beforeEach(() => {
    mockedApi.mockReset()
    vi.mocked(toast.success).mockClear()
    vi.mocked(toast.error).mockClear()
  })

  it('lists and camelizes', async () => {
    mockedApi.mockResolvedValue([{ id: 1, taken_on: '2026-01-02', target_patient_id: 4 }])
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => useDocumentShipmentsQuery('5'), { wrapper: Wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(mockedApi.mock.calls[0][0]).toBe('/patients/5/document_shipments?acting_user_firebase_id=fb')
    expect(result.current.data?.[0].takenOn).toBe('2026-01-02')
  })

  it('creates with the wrapped body, omitting clinic_id when absent, and invalidates', async () => {
    mockedApi.mockResolvedValue({ id: 1, copied_count: 2 })
    const { Wrapper, invalidate } = createWrapper()
    const { result } = renderHook(() => useCreateDocumentShipmentMutation('5'), { wrapper: Wrapper })
    await act(() => result.current.mutateAsync({ takenOn: '2026-01-02', recipientId: '9' }))
    const [url, init] = mockedApi.mock.calls[0]
    expect(url).toBe('/patients/5/document_shipments?acting_user_firebase_id=fb')
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({
      document_shipment: { taken_on: '2026-01-02', recipient_id: '9' },
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['documentShipments', '5'] })
    expect(toast.success).toHaveBeenCalled()
  })

  it('sends clinic_id when given and toasts the API error on failure', async () => {
    mockedApi.mockRejectedValue(new ApiError(422, 'x', { errors: ['Este dentista já recebe esta data nesta clínica'] }))
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => useCreateDocumentShipmentMutation('5'), { wrapper: Wrapper })
    await act(async () => {
      await result.current.mutateAsync({ takenOn: 'd', recipientId: '9', clinicId: '3' }).catch(() => {})
    })
    expect(JSON.parse((mockedApi.mock.calls[0][1] as RequestInit).body as string).document_shipment.clinic_id).toBe('3')
    expect(toast.error).toHaveBeenCalledWith('Este dentista já recebe esta data nesta clínica')
  })

  it('deletes and invalidates', async () => {
    mockedApi.mockResolvedValue(undefined)
    const { Wrapper, invalidate } = createWrapper()
    const { result } = renderHook(() => useDeleteDocumentShipmentMutation('5'), { wrapper: Wrapper })
    await act(() => result.current.mutateAsync('8'))
    expect(mockedApi.mock.calls[0][0]).toBe('/document_shipments/8?acting_user_firebase_id=fb')
    expect((mockedApi.mock.calls[0][1] as RequestInit).method).toBe('DELETE')
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['documentShipments', '5'] })
  })
})
