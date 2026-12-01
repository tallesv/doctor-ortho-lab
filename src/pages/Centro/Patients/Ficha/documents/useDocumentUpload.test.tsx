import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import { api, ApiError } from '@/client/api'
import { useDocumentUpload } from './useDocumentUpload'

const uploadFile = vi.fn()
const deleteFile = vi.fn()

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/client/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/client/api')>()),
  api: vi.fn(),
}))
vi.mock('@/hooks/auth', () => ({ useAuth: () => ({ user: { uid: 'fb' } }) }))
vi.mock('@/hooks/useFileUpload', () => ({
  useFileUpload: () => ({ mutateAsync: (a: unknown) => uploadFile(a) }),
  useFileDelete: () => ({ mutateAsync: (u: string) => deleteFile(u) }),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const mockedApi = vi.mocked(api)
const item = { category: 'radiograph', slot: 'panoramic', takenOn: '2026-01-02' } as const
const files = [new File(['a'], 'a.png'), new File(['b'], 'b.png')]

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

describe('useDocumentUpload', () => {
  beforeEach(() => {
    mockedApi.mockReset()
    uploadFile.mockReset()
    deleteFile.mockReset()
    deleteFile.mockResolvedValue(undefined)
    vi.mocked(toast.success).mockClear()
    vi.mocked(toast.error).mockClear()
  })

  it('uploads both files and creates them in one POST', async () => {
    uploadFile.mockImplementation(async ({ file }: { file: File }) => `https://x/${file.name}`)
    mockedApi.mockResolvedValue([])
    const { result } = renderHook(() => useDocumentUpload('3'), { wrapper })
    let ok = false
    await act(async () => {
      ok = await result.current.upload(files, item)
    })
    expect(ok).toBe(true)
    expect(uploadFile).toHaveBeenCalledTimes(2)
    expect(uploadFile.mock.calls[0][0].path).toMatch(/^patients\/3\/documents\/radiograph\/[0-9a-f-]+-a\.png$/)
    expect(mockedApi).toHaveBeenCalledTimes(1)
    expect(JSON.parse(mockedApi.mock.calls[0][1]?.body as string).patient_documents).toEqual([
      { category: 'radiograph', slot: 'panoramic', url: 'https://x/a.png', taken_on: '2026-01-02' },
      { category: 'radiograph', slot: 'panoramic', url: 'https://x/b.png', taken_on: '2026-01-02' },
    ])
    expect(toast.success).toHaveBeenCalled()
    expect(result.current.busy).toBe(false)
  })

  it('second upload fails: no POST, first file deleted, false', async () => {
    uploadFile
      .mockResolvedValueOnce('https://x/a.png')
      .mockRejectedValueOnce(new Error('storage'))
    const { result } = renderHook(() => useDocumentUpload('3'), { wrapper })
    let ok = true
    await act(async () => {
      ok = await result.current.upload(files, item)
    })
    expect(ok).toBe(false)
    expect(mockedApi).not.toHaveBeenCalled()
    expect(deleteFile).toHaveBeenCalledTimes(1)
    expect(deleteFile).toHaveBeenCalledWith('https://x/a.png')
    expect(toast.error).toHaveBeenCalled()
  })

  it('POST 422: both files deleted, API errors shown, false', async () => {
    uploadFile.mockImplementation(async ({ file }: { file: File }) => `https://x/${file.name}`)
    mockedApi.mockRejectedValue(new ApiError(422, 'x', { errors: ['Data no futuro'] }))
    const { result } = renderHook(() => useDocumentUpload('3'), { wrapper })
    let ok = true
    await act(async () => {
      ok = await result.current.upload(files, item)
    })
    expect(ok).toBe(false)
    expect(deleteFile).toHaveBeenCalledTimes(2)
    expect(toast.error).toHaveBeenCalledWith('Data no futuro')
  })

  it('POST without a response keeps the files (server may have saved them)', async () => {
    uploadFile.mockImplementation(async ({ file }: { file: File }) => `https://x/${file.name}`)
    mockedApi.mockRejectedValue(new TypeError('Failed to fetch'))
    const { result } = renderHook(() => useDocumentUpload('3'), { wrapper })
    let ok = true
    await act(async () => {
      ok = await result.current.upload(files, item)
    })
    expect(ok).toBe(false)
    expect(deleteFile).not.toHaveBeenCalled()
  })

  it('POST without a response invalidates the patient documents list', async () => {
    uploadFile.mockImplementation(async ({ file }: { file: File }) => `https://x/${file.name}`)
    mockedApi.mockRejectedValue(new TypeError('Failed to fetch'))
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useDocumentUpload('3'), { wrapper })
    await act(async () => {
      await result.current.upload(files, item)
    })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['patientDocuments', '3'] })
  })

  it('empty files array is a no-op: false, no request, no toast', async () => {
    const { result } = renderHook(() => useDocumentUpload('3'), { wrapper })
    let ok = true
    await act(async () => {
      ok = await result.current.upload([], item)
    })
    expect(ok).toBe(false)
    expect(uploadFile).not.toHaveBeenCalled()
    expect(mockedApi).not.toHaveBeenCalled()
    expect(toast.success).not.toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })
})
