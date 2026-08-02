import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { setupServer } from 'msw/node'
import CentroBranchesPage from './index'
import { branchesHandlers } from '@/mocks/handlers/branches'
import { branchesFixture, resetBranchesFixture } from '@/mocks/data/branches'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const server = setupServer(...branchesHandlers)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  resetBranchesFixture()
})
afterAll(() => server.close())

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <CentroBranchesPage />
    </QueryClientProvider>,
  )
}

describe('CentroBranchesPage', () => {
  it('renders the fetched branches', async () => {
    renderPage()

    await waitFor(() => expect(screen.getByText(branchesFixture[0].name)).toBeInTheDocument())
    expect(screen.getByText(branchesFixture[1].name)).toBeInTheDocument()
  })

  it('opens the modal and shows a validation error on empty submit', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: '+ Filial' }))
    expect(screen.getByRole('dialog', { name: 'Nova Filial' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(await screen.findByText('Informe o nome da filial.')).toBeInTheDocument()
  })

  it('creates a branch and shows it in the list', async () => {
    const user = userEvent.setup()
    renderPage()

    await waitFor(() => expect(screen.getByText(branchesFixture[0].name)).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: '+ Filial' }))
    await user.type(screen.getByLabelText('Nome da filial'), 'Unidade Leste')
    await user.type(screen.getByLabelText('Cidade'), 'Rio de Janeiro')
    await user.type(screen.getByLabelText('Estado'), 'RJ')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByText('Unidade Leste')).toBeInTheDocument()
  })
})
