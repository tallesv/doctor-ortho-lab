import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage'
import { useFileUpload } from './useFileUpload'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: {}, storage: {} }))
vi.mock('firebase/storage', () => ({
  ref: vi.fn(),
  uploadBytes: vi.fn(),
  getDownloadURL: vi.fn(),
}))

const mockedRef = vi.mocked(ref)
const mockedUploadBytes = vi.mocked(uploadBytes)
const mockedGetDownloadURL = vi.mocked(getDownloadURL)

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

describe('useFileUpload', () => {
  beforeEach(() => {
    mockedRef.mockReset()
    mockedUploadBytes.mockReset()
    mockedGetDownloadURL.mockReset()
  })

  it('uploads the file and resolves with the download URL', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fakeRef = { fullPath: 'service-orders/branch-1/abc-scan.jpg' } as any
    mockedRef.mockReturnValue(fakeRef)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockedUploadBytes.mockResolvedValue({} as any)
    mockedGetDownloadURL.mockResolvedValue('https://firebasestorage.googleapis.com/scan.jpg')

    const { result } = renderHook(() => useFileUpload(), { wrapper: createWrapper() })
    const file = new File(['conteudo'], 'scan.jpg', { type: 'image/jpeg' })

    const url = await result.current.mutateAsync({
      file,
      path: 'service-orders/branch-1/abc-scan.jpg',
    })

    expect(mockedUploadBytes).toHaveBeenCalledWith(fakeRef, file)
    expect(mockedGetDownloadURL).toHaveBeenCalledWith(fakeRef)
    expect(url).toBe('https://firebasestorage.googleapis.com/scan.jpg')
  })

  it('exposes isPending while the upload is in flight', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let resolveUpload: (value: any) => void = () => {}
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockedRef.mockReturnValue({} as any)
    mockedUploadBytes.mockReturnValue(
      new Promise((resolve) => {
        resolveUpload = resolve
      }),
    )
    mockedGetDownloadURL.mockResolvedValue('https://example.com/file.jpg')

    const { result } = renderHook(() => useFileUpload(), { wrapper: createWrapper() })
    const file = new File(['x'], 'x.jpg')

    const uploadPromise = result.current.mutateAsync({ file, path: 'service-orders/1/x.jpg' })

    await waitFor(() => expect(result.current.isPending).toBe(true))

    resolveUpload({})
    await uploadPromise
    await waitFor(() => expect(result.current.isPending).toBe(false))
  })

  it('surfaces an error and does not call getDownloadURL when uploadBytes rejects', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockedRef.mockReturnValue({} as any)
    mockedUploadBytes.mockRejectedValue(new Error('network error'))

    const { result } = renderHook(() => useFileUpload(), { wrapper: createWrapper() })
    const file = new File(['x'], 'x.jpg')

    await expect(
      result.current.mutateAsync({ file, path: 'service-orders/1/x.jpg' }),
    ).rejects.toThrow('network error')

    expect(mockedGetDownloadURL).not.toHaveBeenCalled()
    await waitFor(() => expect(result.current.isError).toBe(true))
  })
})
