import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ref, uploadBytes, getDownloadURL, deleteObject, type UploadResult } from 'firebase/storage'
import { useFileUpload, useFileDelete } from './useFileUpload'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: {}, storage: {} }))
vi.mock('firebase/storage', () => ({
  ref: vi.fn(),
  uploadBytes: vi.fn(),
  getDownloadURL: vi.fn(),
  deleteObject: vi.fn(),
}))

const mockedRef = vi.mocked(ref)
const mockedUploadBytes = vi.mocked(uploadBytes)
const mockedGetDownloadURL = vi.mocked(getDownloadURL)
const mockedDeleteObject = vi.mocked(deleteObject)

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
    mockedDeleteObject.mockReset()
  })

  it('uploads the file and resolves with the download URL', async () => {
    const fakeRef = { fullPath: 'service-orders/branch-1/abc-scan.jpg' } as never
    mockedRef.mockReturnValue(fakeRef)
    mockedUploadBytes.mockResolvedValue({} as never)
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
    let resolveUpload: (value: UploadResult) => void = () => {}
    mockedRef.mockReturnValue({} as never)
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

    resolveUpload({} as UploadResult)
    await uploadPromise
    await waitFor(() => expect(result.current.isPending).toBe(false))
  })

  it('surfaces an error and does not call getDownloadURL when uploadBytes rejects', async () => {
    mockedRef.mockReturnValue({} as never)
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

describe('useFileDelete', () => {
  it('deletes the file at the given download URL', async () => {
    const fakeRef = { fullPath: 'service-orders/branch-1/reports/old-sumario.pdf' } as never
    mockedRef.mockReturnValue(fakeRef)
    mockedDeleteObject.mockResolvedValue(undefined as never)

    const { result } = renderHook(() => useFileDelete(), { wrapper: createWrapper() })

    await result.current.mutateAsync('https://firebasestorage.googleapis.com/old-sumario.pdf')

    expect(mockedRef).toHaveBeenCalledWith(
      expect.anything(),
      'https://firebasestorage.googleapis.com/old-sumario.pdf',
    )
    expect(mockedDeleteObject).toHaveBeenCalledWith(fakeRef)
  })

  it('surfaces an error when deleteObject rejects', async () => {
    mockedRef.mockReturnValue({} as never)
    mockedDeleteObject.mockRejectedValue(new Error('not-found'))

    const { result } = renderHook(() => useFileDelete(), { wrapper: createWrapper() })

    await expect(
      result.current.mutateAsync('https://example.com/gone.pdf'),
    ).rejects.toThrow('not-found')
  })
})
