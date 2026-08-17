import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import CentroServiceOrdersPage from './index'
import { useAuth } from '@/hooks/auth'
import { serviceOrdersHandlers } from '@/mocks/handlers/serviceOrders'
import { serviceOrdersFixture, resetServiceOrdersFixture } from '@/mocks/data/serviceOrders'
import { STUB_CREDIT_BALANCE } from '@/shared/api/Branches'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

// Local, file-scoped branch fixture — the shared Branches mock was removed
// once that domain started hitting the real backend. Ids match the branchId
// values already seeded on serviceOrdersFixture (unchanged, still mocked).
const LOCAL_BRANCHES = [
  { id: 'branch-1', documentation_center_id: 'center-1', name: 'Unidade Matriz' },
  { id: 'branch-2', documentation_center_id: 'center-1', name: 'Unidade Sul' },
]

const server = setupServer(
  http.get('*/users/:firebaseId/branches', () => HttpResponse.json(LOCAL_BRANCHES)),
  ...serviceOrdersHandlers,
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  resetServiceOrdersFixture()
})
afterAll(() => server.close())

function renderPage(initialPath = '/centro/ordens-de-servico') {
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
      <MemoryRouter initialEntries={[initialPath]}>
        <CentroServiceOrdersPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('CentroServiceOrdersPage', () => {
  it('defaults to the first branch and lists only its service orders', async () => {
    renderPage()

    const firstBranchOrder = serviceOrdersFixture.find(
      (os) => os.branchId === LOCAL_BRANCHES[0].id,
    )!
    await waitFor(() => expect(screen.getByText(firstBranchOrder.number)).toBeInTheDocument())

    const otherBranchOrder = serviceOrdersFixture.find(
      (os) => os.branchId !== LOCAL_BRANCHES[0].id,
    )
    if (otherBranchOrder) {
      expect(screen.queryByText(otherBranchOrder.number)).not.toBeInTheDocument()
    }
  })

  it('shows the credits available for the selected branch', async () => {
    renderPage()

    await waitFor(() =>
      expect(screen.getByText(String(STUB_CREDIT_BALANCE))).toBeInTheDocument(),
    )
  })

  it('shows a "Não visualizado" badge for orders admin has changed', async () => {
    renderPage()

    const changed = serviceOrdersFixture.find(
      (os) => os.branchId === LOCAL_BRANCHES[0].id && os.adminChanged,
    )
    if (!changed) throw new Error('fixture must seed an adminChanged OS on the first branch')

    await waitFor(() => expect(screen.getByText(changed.number)).toBeInTheDocument())
    expect(screen.getAllByText('Não visualizado').length).toBeGreaterThan(0)
  })

  it('switches branches via the selector and reloads the list', async () => {
    const user = userEvent.setup()
    renderPage()

    const firstBranchOrder = serviceOrdersFixture.find(
      (os) => os.branchId === LOCAL_BRANCHES[0].id,
    )!
    await waitFor(() => expect(screen.getByText(firstBranchOrder.number)).toBeInTheDocument())

    await user.selectOptions(screen.getByLabelText('Filial:'), LOCAL_BRANCHES[1].id)

    const secondBranchOrder = serviceOrdersFixture.find(
      (os) => os.branchId === LOCAL_BRANCHES[1].id,
    )
    if (secondBranchOrder) {
      await waitFor(() => expect(screen.getByText(secondBranchOrder.number)).toBeInTheDocument())
    }
    expect(screen.queryByText(firstBranchOrder.number)).not.toBeInTheDocument()
  })

  it('shows an error message and does not fetch service orders unscoped when branches fail to load', async () => {
    server.use(http.get('*/users/:firebaseId/branches', () => new HttpResponse(null, { status: 500 })))
    renderPage()

    expect(await screen.findByText('Não foi possível carregar as filiais.')).toBeInTheDocument()
    for (const os of serviceOrdersFixture) {
      expect(screen.queryByText(os.number)).not.toBeInTheDocument()
    }
  })

  it('links "Ver" to the correct OS detail path', async () => {
    renderPage()

    const target = serviceOrdersFixture.find((os) => os.branchId === LOCAL_BRANCHES[0].id)!
    await waitFor(() => expect(screen.getByText(target.number)).toBeInTheDocument())

    const row = screen.getByText(target.number).closest('tr')!
    expect(within(row).getByRole('link', { name: 'Ver' })).toHaveAttribute(
      'href',
      `/centro/ordens-de-servico/${target.id}`,
    )
  })
})
