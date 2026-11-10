import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router'
import { toast } from 'sonner'
import LoginPage from './index'
import { useAuth } from '@/hooks/auth'
import i18n from '@/config/i18n'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: {} }))
vi.mock('@/hooks/auth')
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const mockedUseAuth = vi.mocked(useAuth)

function renderPage(signIn = vi.fn()) {
  mockedUseAuth.mockReturnValue({
    user: null,
    role: null,
    loading: false,
    signIn,
    signOut: vi.fn(),
  })
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<div>Root page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('LoginPage', () => {
  beforeEach(() => {
    vi.mocked(toast.error).mockReset()
  })

  afterEach(async () => {
    await i18n.changeLanguage('pt-BR')
  })

  it('renders in English with an English validation error', async () => {
    await i18n.changeLanguage('en')
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('Enter your email.')).toBeInTheDocument()
  })

  it('shows validation errors when submitting empty fields', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByText('Informe o e-mail.')).toBeInTheDocument()
    expect(screen.getByText('Informe a senha.')).toBeInTheDocument()
  })

  it('signs in with the entered credentials and navigates to / on success', async () => {
    const user = userEvent.setup()
    const signIn = vi.fn().mockResolvedValue(undefined)
    renderPage(signIn)

    await user.type(screen.getByLabelText('E-mail'), 'centro@clinica.com.br')
    await user.type(screen.getByLabelText('Senha'), 'segredo123')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    await waitFor(() =>
      expect(signIn).toHaveBeenCalledWith('centro@clinica.com.br', 'segredo123'),
    )
    expect(await screen.findByText('Root page')).toBeInTheDocument()
  })

  it('shows a generic error toast and stays on the page when sign-in fails', async () => {
    const user = userEvent.setup()
    const signIn = vi.fn().mockRejectedValue(new Error('auth/invalid-credential'))
    renderPage(signIn)

    await user.type(screen.getByLabelText('E-mail'), 'centro@clinica.com.br')
    await user.type(screen.getByLabelText('Senha'), 'senha-errada')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('E-mail ou senha inválidos.'),
    )
    expect(screen.queryByText('Root page')).not.toBeInTheDocument()
  })

  it('shows a loading state on the submit button while signing in', async () => {
    const user = userEvent.setup()
    let resolveSignIn: () => void = () => {}
    const signIn = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSignIn = resolve
        }),
    )
    renderPage(signIn)

    await user.type(screen.getByLabelText('E-mail'), 'centro@clinica.com.br')
    await user.type(screen.getByLabelText('Senha'), 'segredo123')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(screen.getByRole('button', { name: 'Entrar' })).toBeDisabled()

    resolveSignIn()
    await waitFor(() => expect(screen.getByText('Root page')).toBeInTheDocument())
  })

  it('does not call signIn and shows no error toast when required fields are missing', async () => {
    const user = userEvent.setup()
    const signIn = vi.fn()
    renderPage(signIn)

    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    await screen.findByText('Informe o e-mail.')
    expect(signIn).not.toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('links Esqueci minha senha to the doctor-ortho forgot-password page', () => {
    renderPage()

    expect(screen.getByRole('link', { name: 'Esqueci minha senha' })).toHaveAttribute(
      'href',
      'https://doctor-ortho-git-staging-tallesvs-projects.vercel.app/forgot-password',
    )
  })

  it('links Cadastre-se to the doctor-ortho sign-up page', () => {
    renderPage()

    expect(screen.getByRole('link', { name: 'Cadastre-se' })).toHaveAttribute(
      'href',
      'https://doctor-ortho-git-staging-tallesvs-projects.vercel.app/sign-up',
    )
  })
})
