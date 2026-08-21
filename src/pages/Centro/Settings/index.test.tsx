import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClientProvider, QueryClient } from '@tanstack/react-query'
import CentroSettingsPage from './index'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null }, app: { options: {} } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))
vi.mock('firebase/app', () => ({
  initializeApp: vi.fn(() => ({ options: {} })),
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

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <CentroSettingsPage />
    </QueryClientProvider>,
  )
}

describe('CentroSettingsPage', () => {
  it('opens the create-orthodontist-account modal from the button', async () => {
    const user = userEvent.setup()
    renderPage()

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Criar conta de ortodontista' }))

    expect(
      screen.getByRole('dialog', { name: 'Criar conta de ortodontista' }),
    ).toBeInTheDocument()
  })
})
