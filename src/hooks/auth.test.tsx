import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, act } from '@testing-library/react'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import { toast } from 'sonner'
import { AuthProvider, useAuth } from './auth'
import i18n, { getCurrentLanguage } from '@/config/i18n'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('firebase/auth', () => ({
  onAuthStateChanged: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const mockedOnAuthStateChanged = vi.mocked(onAuthStateChanged)
const mockedSignOut = vi.mocked(signOut)

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function Consumer() {
  const { user, role, loading } = useAuth()
  if (loading) return <div>loading</div>
  return <div>{user ? `user:${role}` : 'no user'}</div>
}

describe('AuthProvider / useAuth', () => {
  beforeEach(() => {
    mockedOnAuthStateChanged.mockReset()
    mockedSignOut.mockReset()
    vi.mocked(toast.error).mockReset()
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('starts in a loading state', () => {
    mockedOnAuthStateChanged.mockImplementation(() => () => {})
    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )
    expect(screen.getByText('loading')).toBeInTheDocument()
  })

  it('applies the profile locale from the user record after sign-in', async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({ user_type: 'documentation_center', admin: false, locale: 'es' }),
    )
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)({ uid: '1' })
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() => expect(getCurrentLanguage()).toBe('es'))
    await i18n.changeLanguage('pt-BR')
  })

  it("does not save user A's language onto user B when switching without sign-out", async () => {
    let resolveB: (value: Response) => void = () => {}
    vi.mocked(fetch).mockImplementation((input, init) => {
      const url = String(input)
      if (init?.method === 'PATCH') return Promise.resolve(jsonResponse({}))
      if (url.endsWith('/users/A')) {
        return Promise.resolve(jsonResponse({ user_type: 'documentation_center', locale: null }))
      }
      return new Promise<Response>((resolve) => {
        resolveB = resolve
      })
    })
    let authCallback: (user: unknown) => void = () => {}
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      authCallback = callback as (user: unknown) => void
      authCallback({ uid: 'A' })
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )
    await waitFor(() => expect(screen.getByText('user:documentation_center')).toBeInTheDocument())

    act(() => {
      authCallback({ uid: 'B' })
    })
    await act(async () => {
      resolveB(
        jsonResponse({ user_type: 'documentation_center', locale: getCurrentLanguage() }),
      )
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    const patchedB = vi
      .mocked(fetch)
      .mock.calls.filter(([url, init]) => String(url).endsWith('/users/B') && init?.method === 'PATCH')
    expect(patchedB).toHaveLength(0)
  })

  it('resolves admin role when the user record has admin: true, regardless of user_type', async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({ user_type: 'documentation_center', admin: true }),
    )
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)({ uid: '1' })
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() => expect(screen.getByText('user:admin')).toBeInTheDocument())
  })

  it('maps user_type documentation_center to the documentation_center role', async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({ user_type: 'documentation_center', admin: false }),
    )
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)({ uid: '1' })
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() =>
      expect(screen.getByText('user:documentation_center')).toBeInTheDocument(),
    )
  })

  it('maps user_type dentist to the admin role', async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ user_type: 'dentist', admin: false }))
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)({ uid: '1' })
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() => expect(screen.getByText('user:admin')).toBeInTheDocument())
  })

  it('exposes a null user and role when signed out', async () => {
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)(null)
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() => expect(screen.getByText('no user')).toBeInTheDocument())
  })

  it('signs out and shows an error toast when the user_type has no mapped role', async () => {
    mockedSignOut.mockResolvedValue(undefined)
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ user_type: 'medic', admin: false }))
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)({ uid: '1' })
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() => expect(mockedSignOut).toHaveBeenCalled())
    expect(toast.error).toHaveBeenCalledWith(
      'Não foi possível acessar sua conta. Tente novamente ou contate o suporte.',
    )
  })

  it('signs out and shows an error toast when the role lookup fails', async () => {
    mockedSignOut.mockResolvedValue(undefined)
    vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 500 }))
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)({ uid: '1' })
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() => expect(mockedSignOut).toHaveBeenCalled())
    expect(toast.error).toHaveBeenCalledWith(
      'Não foi possível acessar sua conta. Tente novamente ou contate o suporte.',
    )
  })

  it('does not grant admin for a non-boolean truthy admin value', async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({ user_type: 'documentation_center', admin: 'yes' }),
    )
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)({ uid: '1' })
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() =>
      expect(screen.getByText('user:documentation_center')).toBeInTheDocument(),
    )
  })

  it('ignores a stale role lookup if a newer auth-state change already resolved', async () => {
    let resolveFirstFetch: (value: Response) => void = () => {}
    const firstFetch = new Promise<Response>((resolve) => {
      resolveFirstFetch = resolve
    })
    vi.mocked(fetch)
      .mockReturnValueOnce(firstFetch)
      .mockResolvedValueOnce(jsonResponse({ user_type: 'dentist', admin: false }))

    let authCallback: (user: unknown) => void = () => {}
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      authCallback = callback as (user: unknown) => void
      authCallback({ uid: '1' }) // first invocation — fetch left pending
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    // Second invocation starts and resolves completely before the first's
    // fetch is allowed to finish.
    act(() => {
      authCallback({ uid: '2' })
    })
    await waitFor(() => expect(screen.getByText('user:admin')).toBeInTheDocument())

    // Now let the first (stale) fetch resolve — it must not overwrite the
    // second invocation's already-settled state.
    await act(async () => {
      resolveFirstFetch(jsonResponse({ user_type: 'documentation_center', admin: false }))
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(screen.getByText('user:admin')).toBeInTheDocument()
  })

  it.each([
    ['pending', false],
    ['rejected', false],
    ['pending', true],
  ])(
    'signs out with the approval message for a %s account (admin: %s)',
    async (status, admin) => {
      mockedSignOut.mockResolvedValue(undefined)
      vi.mocked(fetch).mockResolvedValue(
        jsonResponse({ user_type: 'documentation_center', admin, status }),
      )
      mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
        ;(callback as (user: unknown) => void)({ uid: '1' })
        return () => {}
      })

      render(
        <AuthProvider>
          <Consumer />
        </AuthProvider>,
      )

      await waitFor(() => expect(mockedSignOut).toHaveBeenCalled())
      expect(toast.error).toHaveBeenCalledWith(
        'Sua conta ainda não foi aprovada. Aguarde a aprovação de um administrador ou verifique seu e-mail.',
      )
    },
  )

  it('maps an approved documentation_center normally', async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({ user_type: 'documentation_center', admin: false, status: 'approved' }),
    )
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)({ uid: '1' })
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() =>
      expect(screen.getByText('user:documentation_center')).toBeInTheDocument(),
    )
  })
})
