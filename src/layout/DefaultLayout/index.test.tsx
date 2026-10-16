import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import DefaultLayout from './index'
import { AuthProvider } from '@/hooks/auth'
import { ProtectedRoute } from '@/routes/ProtectedRoute'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/components/NotificationBell', () => ({ default: () => null }))
vi.mock('firebase/auth', () => ({
  onAuthStateChanged: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
}))

const mockedOnAuthStateChanged = vi.mocked(onAuthStateChanged)
const mockedSignOut = vi.mocked(signOut)

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('DefaultLayout sign-out flow', () => {
  beforeEach(() => {
    mockedOnAuthStateChanged.mockReset()
    mockedSignOut.mockReset()
    vi.stubGlobal('fetch', vi.fn())
  })

  it('redirects to /login after signing out from a protected page', async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({ user_type: 'documentation_center', admin: false }),
    )

    // Captures the real callback AuthProvider registers, so this test can
    // simulate Firebase re-invoking it with `null` after sign-out — the same
    // way the real SDK does, without a real network call.
    let authCallback: (user: unknown) => void = () => {}
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      authCallback = callback as (user: unknown) => void
      authCallback({ uid: '1', email: 'centro@clinica.com.br' })
      return () => {}
    })
    mockedSignOut.mockImplementation(async () => {
      authCallback(null)
    })

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/centro']}>
          <Routes>
            <Route element={<ProtectedRoute allowedRoles={['documentation_center']} />}>
              <Route element={<DefaultLayout />}>
                <Route path="/centro" element={<div>Centro home</div>} />
              </Route>
            </Route>
            <Route path="/login" element={<div>Login page</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    )

    await screen.findByText('Centro home')

    await user.click(screen.getByRole('button', { name: 'Menu do usuário' }))
    await user.click(screen.getByRole('menuitem', { name: /Sair/ }))

    await waitFor(() => expect(screen.getByText('Login page')).toBeInTheDocument())
  })
})
