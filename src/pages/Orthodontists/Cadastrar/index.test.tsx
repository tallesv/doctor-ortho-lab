import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initializeApp, deleteApp } from 'firebase/app'
import {
  initializeAuth,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
} from 'firebase/auth'
import { act } from 'react'
import i18n from '@/config/i18n'
import CadastrarOrtodontistaPage from './index'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({
  auth: { currentUser: null },
  app: { options: {} },
}))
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

const mockedCreateUser = vi.mocked(createUserWithEmailAndPassword)
const mockedSendReset = vi.mocked(sendPasswordResetEmail)
const mockedInitializeApp = vi.mocked(initializeApp)
const mockedInitializeAuth = vi.mocked(initializeAuth)
const mockedDeleteApp = vi.mocked(deleteApp)

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <CadastrarOrtodontistaPage />
    </QueryClientProvider>,
  )
}

describe('CadastrarOrtodontistaPage', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    mockedCreateUser.mockReset()
    mockedSendReset.mockReset()
    mockedInitializeApp.mockReset().mockReturnValue({ options: {} } as never)
    mockedInitializeAuth.mockReset().mockReturnValue({} as never)
    mockedDeleteApp.mockReset().mockResolvedValue(undefined)
  })

  it('renders the page heading and the two fields', () => {
    renderPage()
    expect(screen.getByRole('heading', { name: 'Cadastrar Ortodontista' })).toBeInTheDocument()
    expect(screen.getByLabelText('Nome')).toBeInTheDocument()
    expect(screen.getByLabelText('E-mail')).toBeInTheDocument()
  })

  it('labels the submit button "Incluir conta" and never shows "Criar Conta"', () => {
    renderPage()
    expect(screen.getByRole('button', { name: 'Incluir conta' })).toHaveAttribute('type', 'submit')
    expect(screen.queryByText('Criar Conta')).not.toBeInTheDocument()
  })

  it('shows "Incluindo..." on a disabled submit button while the request is pending', async () => {
    const user = userEvent.setup()
    mockedCreateUser.mockReturnValue(new Promise(() => {}))
    renderPage()

    await user.type(screen.getByLabelText('Nome'), 'Ana Souza')
    await user.type(screen.getByLabelText('E-mail'), 'ana@example.com')
    await user.click(screen.getByRole('button', { name: 'Incluir conta' }))

    const pendingButton = await screen.findByRole('button', { name: 'Incluindo...' })
    expect(pendingButton).toBeDisabled()
    expect(pendingButton.querySelector('.animate-spin')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Incluir conta' })).not.toBeInTheDocument()
  })

  it('shows required-field validation errors on empty submit', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Incluir conta' }))

    expect(await screen.findByText('Informe o nome.')).toBeInTheDocument()
    expect(screen.getByText('Informe o e-mail.')).toBeInTheDocument()
  })

  it('clears all fields when Limpar is clicked', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.type(screen.getByLabelText('Nome'), 'Ana Souza')
    await user.type(screen.getByLabelText('E-mail'), 'ana@example.com')

    await user.click(screen.getByRole('button', { name: 'Limpar' }))

    expect(screen.getByLabelText('Nome')).toHaveValue('')
    expect(screen.getByLabelText('E-mail')).toHaveValue('')
  })

  it('creates the account and resets the form on success', async () => {
    const user = userEvent.setup()
    mockedCreateUser.mockResolvedValue({
      user: { delete: vi.fn(), uid: 'firebase-uid-123' },
    } as never)
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({}), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    mockedSendReset.mockResolvedValue(undefined)
    renderPage()

    await user.type(screen.getByLabelText('Nome'), 'Ana Souza')
    await user.type(screen.getByLabelText('E-mail'), 'ana@example.com')
    await user.click(screen.getByRole('button', { name: 'Incluir conta' }))

    await waitFor(() => expect(screen.getByLabelText('Nome')).toHaveValue(''))
    expect(screen.getByLabelText('E-mail')).toHaveValue('')
  })

  it('shows an inline email error when Firebase reports the email is already in use', async () => {
    const user = userEvent.setup()
    const { FirebaseError } = await import('firebase/app')
    mockedCreateUser.mockRejectedValue(
      new FirebaseError('auth/email-already-in-use', 'already in use'),
    )
    renderPage()

    await user.type(screen.getByLabelText('Nome'), 'Ana Souza')
    await user.type(screen.getByLabelText('E-mail'), 'ana@example.com')
    await user.click(screen.getByRole('button', { name: 'Incluir conta' }))

    expect(await screen.findByText('Este e-mail já possui uma conta.')).toBeInTheDocument()
  })

  it('re-translates a visible validation error when the language changes', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: 'Incluir conta' }))
    expect(await screen.findByText('Informe o nome.')).toBeInTheDocument()

    try {
      await act(() => i18n.changeLanguage('en'))
      expect(screen.getByText('Enter the name.')).toBeInTheDocument()
      expect(screen.queryByText('Informe o nome.')).not.toBeInTheDocument()
    } finally {
      await act(() => i18n.changeLanguage('pt-BR'))
    }
  })
})
