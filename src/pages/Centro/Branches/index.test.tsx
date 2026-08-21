import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import CentroBranchesPage from './index'
import { useAuth } from '@/hooks/auth'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function renderPage() {
  mockedUseAuth.mockReturnValue({
    user: { uid: 'firebase_doccenter_1' } as never,
    role: 'documentation_center',
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <CentroBranchesPage />
    </QueryClientProvider>,
  )
}

const RAW_BRANCHES = [
  {
    id: 3,
    documentation_center_id: 4,
    name: 'Filial Paulista',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 5,
    documentation_center_id: 4,
    name: 'Filial Moema',
    created_at: '2026-02-01T00:00:00.000Z',
    updated_at: '2026-02-01T00:00:00.000Z',
  },
]

describe('CentroBranchesPage', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  it('fetches from /users/:firebaseId/branches and renders the fetched branches', async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse(RAW_BRANCHES))
    renderPage()

    await waitFor(() => expect(screen.getByText('Filial Paulista')).toBeInTheDocument())
    expect(screen.getByText('Filial Moema')).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/users/firebase_doccenter_1/branches'),
      expect.anything(),
    )
  })

  it('shows the loading state while the list is in flight', async () => {
    let resolveFetch: (value: Response) => void = () => {}
    vi.mocked(fetch).mockReturnValue(
      new Promise((resolve) => {
        resolveFetch = resolve
      }),
    )
    renderPage()

    expect(screen.getByText('Carregando...')).toBeInTheDocument()

    resolveFetch(jsonResponse(RAW_BRANCHES))
    await waitFor(() => expect(screen.getByText('Filial Paulista')).toBeInTheDocument())
    expect(screen.queryByText('Carregando...')).not.toBeInTheDocument()
  })

  it('shows the empty state when the center has no branches', async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse([]))
    renderPage()

    expect(await screen.findByText('Nenhuma filial cadastrada.')).toBeInTheDocument()
  })

  it('shows an error message when the list request fails', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 500 }))
    renderPage()

    expect(await screen.findByText('Não foi possível carregar as filiais.')).toBeInTheDocument()
  })

  it('opens the modal and shows a validation error on empty submit', async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockResolvedValue(jsonResponse([]))
    renderPage()

    await user.click(screen.getByRole('button', { name: '+ Filial' }))
    expect(screen.getByRole('dialog', { name: 'Nova Filial' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(await screen.findByText('Informe o nome da filial.')).toBeInTheDocument()
  })

  it('clears the form when the modal is closed and reopened', async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockResolvedValue(jsonResponse([]))
    renderPage()

    await user.click(screen.getByRole('button', { name: '+ Filial' }))
    await user.type(screen.getByLabelText('Nome da filial'), 'Unidade Norte')

    await user.click(screen.getByRole('button', { name: 'Fechar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: '+ Filial' }))

    expect(screen.getByLabelText('Nome da filial')).toHaveValue('')
  })

  it('creates a branch with a wrapped, snake_case body against /users/:firebaseId/branches, and shows it in the list', async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockResolvedValue(jsonResponse([]))
    renderPage()

    await waitFor(() => expect(screen.getByText('Nenhuma filial cadastrada.')).toBeInTheDocument())

    const createdBranch = {
      id: 9,
      documentation_center_id: 4,
      name: 'Unidade Leste',
      created_at: '2026-03-01T00:00:00.000Z',
      updated_at: '2026-03-01T00:00:00.000Z',
    }
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(createdBranch, 201))
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse([...RAW_BRANCHES, createdBranch]))

    await user.click(screen.getByRole('button', { name: '+ Filial' }))
    await user.type(screen.getByLabelText('Nome da filial'), 'Unidade Leste')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByText('Unidade Leste')).toBeInTheDocument()

    const createCall = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === 'POST')
    expect(createCall?.[0]).toContain('/users/firebase_doccenter_1/branches')
    expect(JSON.parse(createCall![1]!.body as string)).toEqual({ branch: { name: 'Unidade Leste' } })
  })

  it('shows the created date for each branch', async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse(RAW_BRANCHES))
    renderPage()

    await waitFor(() => expect(screen.getByText('Filial Paulista')).toBeInTheDocument())
    // Derived from the fixture rather than a hardcoded string: created_at is a
    // full timestamp (not a date-only field), so which calendar date it
    // renders as depends on the machine's local timezone — computing the
    // expectation the same way the component does keeps this test passing
    // regardless of the timezone it runs in.
    expect(
      screen.getByText(new Date(RAW_BRANCHES[0].created_at).toLocaleDateString('pt-BR')),
    ).toBeInTheDocument()
    expect(
      screen.getByText(new Date(RAW_BRANCHES[1].created_at).toLocaleDateString('pt-BR')),
    ).toBeInTheDocument()
  })

  it('opens the edit modal prefilled with the row branch, and updates it on submit', async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockResolvedValue(jsonResponse(RAW_BRANCHES))
    renderPage()

    await waitFor(() => expect(screen.getByText('Filial Paulista')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Editar Filial Paulista' }))
    expect(screen.getByRole('dialog', { name: 'Editar Filial' })).toBeInTheDocument()
    expect(screen.getByLabelText('Nome da filial')).toHaveValue('Filial Paulista')

    const updatedBranch = {
      id: 3,
      documentation_center_id: 4,
      name: 'Filial Paulista Renomeada',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-03T00:00:00.000Z',
    }
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(updatedBranch))
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse([updatedBranch, RAW_BRANCHES[1]]),
    )

    await user.clear(screen.getByLabelText('Nome da filial'))
    await user.type(screen.getByLabelText('Nome da filial'), 'Filial Paulista Renomeada')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByText('Filial Paulista Renomeada')).toBeInTheDocument()

    const patchCall = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === 'PATCH')
    expect(patchCall?.[0]).toContain('/branches/3')
  })
})
