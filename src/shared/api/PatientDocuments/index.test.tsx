import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import { api, ApiError } from '@/client/api'
import {
  useCreatePatientDocumentsMutation,
  useDeletePatientDocumentMutation,
  usePatientDocumentDatesQuery,
  usePatientDocumentsQuery,
  useUpdatePatientDocumentMutation,
} from './index'
import type { PatientDocument } from '@/@types'

const deleteFile = vi.fn()

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/client/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/client/api')>()),
  api: vi.fn(),
}))
vi.mock('@/hooks/auth', () => ({ useAuth: () => ({ user: { uid: 'fb' } }) }))
vi.mock('@/hooks/useFileUpload', () => ({
  useFileDelete: () => ({ mutateAsync: (url: string) => deleteFile(url) }),
}))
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

const doc = { id: '9', url: 'https://x/f.png' } as PatientDocument

describe('PatientDocuments api', () => {
  beforeEach(() => {
    mockedApi.mockReset()
    deleteFile.mockReset()
    vi.mocked(toast.success).mockClear()
    vi.mocked(toast.error).mockClear()
  })

  it('lists by category with the actor and camelizes', async () => {
    mockedApi.mockResolvedValue([{ id: 1, patient_id: 3, taken_on: '2026-01-02' }])
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => usePatientDocumentsQuery('3', 'photograph'), { wrapper: Wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(mockedApi).toHaveBeenCalledWith(
      '/patients/3/patient_documents?acting_user_firebase_id=fb&category=photograph',
    )
    expect(result.current.data?.[0]).toMatchObject({ id: '1', patientId: '3', takenOn: '2026-01-02' })
  })

  it('lists the distinct dates of all categories, most recent first, under the documents prefix', async () => {
    mockedApi.mockResolvedValue([
      { id: 1, taken_on: '2026-01-02', category: 'photograph' },
      { id: 2, taken_on: '2026-03-04', category: 'radiograph' },
      { id: 3, taken_on: '2026-01-02', category: 'laudo' },
    ])
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    function Wrapper({ children }: { children: ReactNode }) {
      return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    }
    const { result } = renderHook(() => usePatientDocumentDatesQuery('3'), { wrapper: Wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(mockedApi).toHaveBeenCalledWith('/patients/3/patient_documents?acting_user_firebase_id=fb')
    expect(result.current.data).toEqual(['2026-03-04', '2026-01-02'])
    // invalidated together with the per-category lists
    expect(queryClient.getQueryCache().findAll({ queryKey: ['patientDocuments', '3'] })).toHaveLength(1)
  })

  it('create posts snake_case documents silently and invalidates', async () => {
    mockedApi.mockResolvedValue([])
    const { Wrapper, invalidate } = createWrapper()
    const { result } = renderHook(() => useCreatePatientDocumentsMutation('3'), { wrapper: Wrapper })
    await act(() =>
      result.current.mutateAsync([{ category: 'laudo', slot: 'laudo_panoramic', url: 'u', takenOn: '2026-01-02' }]),
    )
    const [path, init] = mockedApi.mock.calls[0]
    expect(path).toBe('/patients/3/patient_documents?acting_user_firebase_id=fb')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(init?.body as string)).toEqual({
      patient_documents: [{ category: 'laudo', slot: 'laudo_panoramic', url: 'u', taken_on: '2026-01-02' }],
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['patientDocuments', '3'] })
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('update patches taken_on', async () => {
    mockedApi.mockResolvedValue({ id: 9 })
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => useUpdatePatientDocumentMutation('3'), { wrapper: Wrapper })
    await act(() => result.current.mutateAsync({ id: '9', takenOn: '2026-02-03' }))
    const [path, init] = mockedApi.mock.calls[0]
    expect(path).toBe('/patient_documents/9?acting_user_firebase_id=fb')
    expect(init?.method).toBe('PATCH')
    expect(JSON.parse(init?.body as string)).toEqual({ patient_document: { taken_on: '2026-02-03' } })
    expect(toast.success).toHaveBeenCalled()
  })

  it('update shows the API errors on failure', async () => {
    mockedApi.mockRejectedValue(new ApiError(422, 'x', { errors: ['Data inválida'] }))
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => useUpdatePatientDocumentMutation('3'), { wrapper: Wrapper })
    await act(() => result.current.mutateAsync({ id: '9', slot: 'other' }).catch(() => undefined))
    expect(toast.error).toHaveBeenCalledWith('Data inválida')
  })

  it('delete removes the Storage file after the API call', async () => {
    mockedApi.mockResolvedValue(undefined)
    deleteFile.mockResolvedValue(undefined)
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => useDeletePatientDocumentMutation('3'), { wrapper: Wrapper })
    await act(() => result.current.mutateAsync(doc))
    expect(mockedApi.mock.calls[0][1]?.method).toBe('DELETE')
    expect(deleteFile).toHaveBeenCalledWith('https://x/f.png')
    expect(mockedApi.mock.invocationCallOrder[0]).toBeLessThan(deleteFile.mock.invocationCallOrder[0])
    expect(toast.success).toHaveBeenCalled()
  })

  it('delete ignores a Storage failure', async () => {
    mockedApi.mockResolvedValue(undefined)
    deleteFile.mockRejectedValue(new Error('storage'))
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => useDeletePatientDocumentMutation('3'), { wrapper: Wrapper })
    await act(() => result.current.mutateAsync(doc))
    expect(toast.error).not.toHaveBeenCalled()
    expect(toast.success).toHaveBeenCalled()
  })

  it('delete does not touch Storage when the API fails', async () => {
    mockedApi.mockRejectedValue(new ApiError(403, 'x', { error: 'Sem permissão' }))
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => useDeletePatientDocumentMutation('3'), { wrapper: Wrapper })
    await act(() => result.current.mutateAsync(doc).catch(() => undefined))
    expect(deleteFile).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledWith('Sem permissão')
  })
})
