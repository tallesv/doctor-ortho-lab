import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { onAuthStateChanged } from 'firebase/auth'
import { AuthProvider, useAuth } from './auth'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('firebase/auth', () => ({
  onAuthStateChanged: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
}))

const mockedOnAuthStateChanged = vi.mocked(onAuthStateChanged)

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

  it('maps user_type dentist to the orthodontist role', async () => {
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

    await waitFor(() => expect(screen.getByText('user:orthodontist')).toBeInTheDocument())
  })

  it('resolves an unrecognized user_type to a null role', async () => {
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

    await waitFor(() => expect(screen.getByText('user:null')).toBeInTheDocument())
  })

  it('resolves role to null (and still settles loading) when the user lookup fails', async () => {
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
