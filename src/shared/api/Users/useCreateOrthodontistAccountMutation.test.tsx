import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import { initializeApp, deleteApp, FirebaseError } from 'firebase/app'
import { initializeAuth, createUserWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth'
import {
  useCreateOrthodontistAccountMutation,
  EmailAlreadyInUseError,
} from './useCreateOrthodontistAccountMutation'
import { api } from '@/client/api'
import i18n from '@/config/i18n'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({
  auth: { currentUser: null },
  app: { options: { apiKey: 'test-key' } },
}))
vi.mock('@/client/api')
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}))
vi.mock('firebase/app', () => ({
  initializeApp: vi.fn(),
  deleteApp: vi.fn(),
  FirebaseError: class MockFirebaseError extends Error {
    code: string
    constructor(code: string, message: string) {
      super(message)
      this.code = code
    }
  },
}))
vi.mock('firebase/auth', () => ({
  initializeAuth: vi.fn(),
  inMemoryPersistence: {},
  createUserWithEmailAndPassword: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
}))

const mockedApi = vi.mocked(api)
const mockedCreateUser = vi.mocked(createUserWithEmailAndPassword)
const mockedSendReset = vi.mocked(sendPasswordResetEmail)
const mockedDeleteApp = vi.mocked(deleteApp)
const mockedInitializeApp = vi.mocked(initializeApp)
const mockedInitializeAuth = vi.mocked(initializeAuth)

const INPUT = { name: 'Ana Souza', email: 'ana@example.com' }

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
  return { Wrapper, invalidateSpy }
}

function deleteUserMock() {
  return vi.fn().mockResolvedValue(undefined)
}

describe('useCreateOrthodontistAccountMutation', () => {
  beforeEach(() => {
    mockedApi.mockReset()
    mockedCreateUser.mockReset()
    mockedSendReset.mockReset()
    mockedDeleteApp.mockReset().mockResolvedValue(undefined)
    mockedInitializeApp.mockReset().mockReturnValue({ options: {} } as never)
    mockedInitializeAuth.mockReset().mockReturnValue({} as never)
    vi.mocked(toast.success).mockReset()
    vi.mocked(toast.error).mockReset()
    vi.mocked(toast.warning).mockReset()
  })

  afterEach(async () => {
    await i18n.changeLanguage('pt-BR')
  })

  it('sends the reset email in the app language and no locale in the body', async () => {
    await i18n.changeLanguage('es')
    const auth = {} as { languageCode?: string }
    mockedInitializeAuth.mockReturnValue(auth as never)
    mockedCreateUser.mockResolvedValue({ user: { delete: deleteUserMock(), uid: 'u1' } } as never)
    mockedApi.mockResolvedValue(undefined)
    mockedSendReset.mockImplementation((a) => {
      expect((a as typeof auth).languageCode).toBe('es')
      return Promise.resolve()
    })
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => useCreateOrthodontistAccountMutation(), { wrapper: Wrapper })
    result.current.mutate(INPUT)
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(mockedSendReset).toHaveBeenCalled()
    expect(JSON.parse(mockedApi.mock.calls[0][1]!.body as string)).not.toHaveProperty('locale')
  })

  it('creates the Firebase user, posts to /users, sends the reset email, invalidates users, and shows success', async () => {
    const deleteUser = deleteUserMock()
    mockedCreateUser.mockResolvedValue({ user: { delete: deleteUser, uid: 'firebase-uid-123' } } as never)
    mockedApi.mockResolvedValue(undefined)
    mockedSendReset.mockResolvedValue(undefined)
    const { Wrapper, invalidateSpy } = createWrapper()

    const { result } = renderHook(() => useCreateOrthodontistAccountMutation(), {
      wrapper: Wrapper,
    })
    result.current.mutate(INPUT)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(mockedApi).toHaveBeenCalledWith('/users', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Ana Souza',
        email: 'ana@example.com',
        firebase_id: 'firebase-uid-123',
      }),
    })
    expect(mockedSendReset).toHaveBeenCalledWith(expect.anything(), 'ana@example.com')
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['users'] })
    expect(toast.success).toHaveBeenCalled()
    expect(deleteUser).not.toHaveBeenCalled()
    expect(mockedDeleteApp).toHaveBeenCalled()
  })

  it('throws EmailAlreadyInUseError and does not call /users when Firebase reports the email is taken', async () => {
    mockedCreateUser.mockRejectedValue(
      new FirebaseError('auth/email-already-in-use', 'already in use'),
    )
    const { Wrapper } = createWrapper()

    const { result } = renderHook(() => useCreateOrthodontistAccountMutation(), {
      wrapper: Wrapper,
    })
    result.current.mutate(INPUT)

    await waitFor(() => expect(result.current.isError).toBe(true))

    expect(result.current.error).toBeInstanceOf(EmailAlreadyInUseError)
    expect(mockedApi).not.toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('shows a generic error toast for any other Firebase account-creation failure', async () => {
    mockedCreateUser.mockRejectedValue(new Error('network down'))
    const { Wrapper } = createWrapper()

    const { result } = renderHook(() => useCreateOrthodontistAccountMutation(), {
      wrapper: Wrapper,
    })
    result.current.mutate(INPUT)

    await waitFor(() => expect(result.current.isError).toBe(true))

    expect(mockedApi).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalled()
  })

  it('rolls back the Firebase user when POST /users fails', async () => {
    const deleteUser = deleteUserMock()
    mockedCreateUser.mockResolvedValue({ user: { delete: deleteUser, uid: 'firebase-uid-123' } } as never)
    mockedApi.mockRejectedValue(new Error('validation failed'))
    const { Wrapper } = createWrapper()

    const { result } = renderHook(() => useCreateOrthodontistAccountMutation(), {
      wrapper: Wrapper,
    })
    result.current.mutate(INPUT)

    await waitFor(() => expect(result.current.isError).toBe(true))

    expect(deleteUser).toHaveBeenCalled()
    expect(mockedSendReset).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalled()
  })

  it('does not roll back and shows a warning toast when the reset email fails to send', async () => {
    const deleteUser = deleteUserMock()
    mockedCreateUser.mockResolvedValue({ user: { delete: deleteUser, uid: 'firebase-uid-123' } } as never)
    mockedApi.mockResolvedValue(undefined)
    mockedSendReset.mockRejectedValue(new Error('email service down'))
    const { Wrapper, invalidateSpy } = createWrapper()

    const { result } = renderHook(() => useCreateOrthodontistAccountMutation(), {
      wrapper: Wrapper,
    })
    result.current.mutate(INPUT)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(deleteUser).not.toHaveBeenCalled()
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['users'] })
    expect(toast.warning).toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })
})
