import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { onAuthStateChanged, getIdTokenResult } from 'firebase/auth'
import { AuthProvider, useAuth } from './auth'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: {} }))
vi.mock('firebase/auth', () => ({
  onAuthStateChanged: vi.fn(),
  getIdTokenResult: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
}))

const mockedOnAuthStateChanged = vi.mocked(onAuthStateChanged)
const mockedGetIdTokenResult = vi.mocked(getIdTokenResult)

function Consumer() {
  const { user, role, loading } = useAuth()
  if (loading) return <div>loading</div>
  return <div>{user ? `user:${role}` : 'no user'}</div>
}

describe('AuthProvider / useAuth', () => {
  beforeEach(() => {
    mockedOnAuthStateChanged.mockReset()
    mockedGetIdTokenResult.mockReset()
    // Explicit per test: never rely on whatever real .env the machine running
    // these tests happens to have (see src/client/api.test.ts's note on the
    // same pattern). Most tests below exercise the mock-enabled path; the
    // gate gets its own tests further down with this overridden to 'false'.
    vi.stubEnv('VITE_USE_MOCKS', 'true')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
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

  it('exposes the role read from the ID token custom claim once signed in', async () => {
    mockedGetIdTokenResult.mockResolvedValue({ claims: { role: 'admin' } } as never)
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

  it('mocks the role as documentation_center when the ID token has no role claim (temporary until the backend sets one)', async () => {
    mockedGetIdTokenResult.mockResolvedValue({ claims: {} } as never)
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)({ uid: '1' })
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() => expect(screen.getByText('user:documentation_center')).toBeInTheDocument())
  })

  it('mocks the role as documentation_center when the ID token has an unrecognized role claim', async () => {
    mockedGetIdTokenResult.mockResolvedValue({ claims: { role: 'unknown-role' } } as never)
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)({ uid: '1' })
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() => expect(screen.getByText('user:documentation_center')).toBeInTheDocument())
  })

  it('mocks the role as documentation_center (and still settles loading) when reading the ID token fails', async () => {
    mockedGetIdTokenResult.mockRejectedValue(new Error('network error'))
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)({ uid: '1' })
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() => expect(screen.getByText('user:documentation_center')).toBeInTheDocument())
  })

  it('resolves role to null (not the mock) for an unrecognized claim when VITE_USE_MOCKS is not enabled', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false')
    mockedGetIdTokenResult.mockResolvedValue({ claims: {} } as never)
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)({ uid: '1' })
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() => expect(screen.getByText('user:null')).toBeInTheDocument())
  })

  it('resolves role to null (not the mock) when the token read fails and VITE_USE_MOCKS is not enabled', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false')
    mockedGetIdTokenResult.mockRejectedValue(new Error('network error'))
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)({ uid: '1' })
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() => expect(screen.getByText('user:null')).toBeInTheDocument())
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
})
