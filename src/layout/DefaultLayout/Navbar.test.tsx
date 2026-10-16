import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import userEvent from '@testing-library/user-event'
import Navbar from './Navbar'
import { useAuth } from '@/hooks/auth'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: {} }))
vi.mock('@/hooks/auth')
// O sininho é coberto por src/components/NotificationBell.test.tsx; aqui ele
// entraria só para exigir um QueryClientProvider que este teste não monta.
vi.mock('@/components/NotificationBell', () => ({ default: () => null }))

const mockedUseAuth = vi.mocked(useAuth)

function renderNavbar(signOut = vi.fn()) {
  mockedUseAuth.mockReturnValue({
    user: { email: 'centro@clinica.com.br' } as never,
    role: 'documentation_center',
    loading: false,
    signIn: vi.fn(),
    signOut,
  })
  return render(
    <MemoryRouter>
      <Navbar onToggleSidebar={vi.fn()} />
    </MemoryRouter>,
  )
}

describe('Navbar', () => {
  beforeEach(() => {
    mockedUseAuth.mockReset()
  })

  it('links the logo to the home page', () => {
    renderNavbar()
    expect(screen.getByRole('link', { name: 'Doctor Ortho' })).toHaveAttribute('href', '/home')
  })

  it('keeps the user menu closed by default', () => {
    renderNavbar()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('opens the menu on click, showing the signed-in email and a Sair action', async () => {
    const user = userEvent.setup()
    renderNavbar()

    await user.click(screen.getByRole('button', { name: 'Menu do usuário' }))

    expect(screen.getByText('centro@clinica.com.br')).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Sair/ })).toBeInTheDocument()
  })

  it('closes the menu when clicking outside it', async () => {
    const user = userEvent.setup()
    renderNavbar()

    await user.click(screen.getByRole('button', { name: 'Menu do usuário' }))
    expect(screen.getByRole('menu')).toBeInTheDocument()

    fireEvent.mouseDown(document.body)

    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('closes the menu when pressing Escape', async () => {
    const user = userEvent.setup()
    renderNavbar()

    await user.click(screen.getByRole('button', { name: 'Menu do usuário' }))
    expect(screen.getByRole('menu')).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })

    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('calls signOut when Sair is clicked', async () => {
    const user = userEvent.setup()
    const signOut = vi.fn().mockResolvedValue(undefined)
    renderNavbar(signOut)

    await user.click(screen.getByRole('button', { name: 'Menu do usuário' }))
    await user.click(screen.getByRole('menuitem', { name: /Sair/ }))

    await waitFor(() => expect(signOut).toHaveBeenCalled())
  })

  it('shows a loading state on Sair while signing out, then closes the menu', async () => {
    const user = userEvent.setup()
    let resolveSignOut: () => void = () => {}
    const signOut = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSignOut = resolve
        }),
    )
    renderNavbar(signOut)

    await user.click(screen.getByRole('button', { name: 'Menu do usuário' }))
    await user.click(screen.getByRole('menuitem', { name: /Sair/ }))

    expect(screen.getByRole('menuitem', { name: /Saindo/ })).toBeDisabled()

    resolveSignOut()
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())
  })
})
