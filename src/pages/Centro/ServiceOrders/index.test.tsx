import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import CentroServiceOrdersPage from './index'
import { useAuth } from '@/hooks/auth'
import { STUB_CREDIT_BALANCE } from '@/shared/api/Branches'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

const LOCAL_BRANCHES = [
  { id: 'branch-1', documentation_center_id: 'center-1', name: 'Unidade Matriz' },
  { id: 'branch-2', documentation_center_id: 'center-1', name: 'Unidade Sul' },
]

function serviceOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: 3,
    branch_id: 3,
    orthodontist_id: 1,
    order_number: 'OS-2026-001',
    status: 'sent',
    request_date: '2026-08-08',
    response_date: null,
    patient_name: 'Maria Silva',
    age: 14,
    dentition: 'mixed',
    opinion: 'ortho_surgical',
    upper_arch: null,
    lower_arch: null,
    profile_teleradiography: null,
    created_at: '2026-08-08T10:00:00.000Z',
    updated_at: '2026-08-08T10:00:00.000Z',
    branch: { id: 3, documentation_center_id: 4, name: 'Filial Paulista' },
    orthodontist: {
      id: 1,
      name: 'Dr. Exemplo',
      email: 'exemplo@clinicabr.com',
      phone_number: '(11) 99999-9999',
      specialty: 'Ortodontia',
      firebase_id: 'firebase_123456',
    },
    ...overrides,
  }
}

const BRANCH_1_ORDERS = [serviceOrder({ id: 10, order_number: 'OS-2026-010' })]
const BRANCH_2_ORDERS = [serviceOrder({ id: 20, order_number: 'OS-2026-020' })]

const server = setupServer(
  http.get('*/users/:firebaseId/branches', () => HttpResponse.json(LOCAL_BRANCHES)),
  http.get('*/branches/:branchId/service_orders', ({ params }) => {
    if (params.branchId === 'branch-1') return HttpResponse.json(BRANCH_1_ORDERS)
    if (params.branchId === 'branch-2') return HttpResponse.json(BRANCH_2_ORDERS)
    return HttpResponse.json([])
  }),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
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

    await waitFor(() => expect(screen.getByText('OS-2026-010')).toBeInTheDocument())
    expect(screen.queryByText('OS-2026-020')).not.toBeInTheDocument()
  })

  it('shows the credits available for the selected branch', async () => {
    renderPage()

    await waitFor(() =>
      expect(screen.getByText(String(STUB_CREDIT_BALANCE))).toBeInTheDocument(),
    )
  })

  it('does not show a "Não visualizado" badge (no such field on the real backend)', async () => {
    renderPage()

    await waitFor(() => expect(screen.getByText('OS-2026-010')).toBeInTheDocument())
    expect(screen.queryByText('Não visualizado')).not.toBeInTheDocument()
  })

  it('switches branches via the selector and reloads the list', async () => {
    const user = userEvent.setup()
    renderPage()

    await waitFor(() => expect(screen.getByText('OS-2026-010')).toBeInTheDocument())

    await user.selectOptions(screen.getByLabelText('Filial:'), 'branch-2')

    await waitFor(() => expect(screen.getByText('OS-2026-020')).toBeInTheDocument())
    expect(screen.queryByText('OS-2026-010')).not.toBeInTheDocument()
  })

  it('shows an error message and does not fetch service orders unscoped when branches fail to load', async () => {
    server.use(
      http.get('*/users/:firebaseId/branches', () => new HttpResponse(null, { status: 500 })),
    )
    renderPage()

    expect(await screen.findByText('Não foi possível carregar as filiais.')).toBeInTheDocument()
    expect(screen.queryByText('OS-2026-010')).not.toBeInTheDocument()
    expect(screen.queryByText('OS-2026-020')).not.toBeInTheDocument()
  })

  it('links "Ver" to the correct OS detail path', async () => {
    renderPage()

    await waitFor(() => expect(screen.getByText('OS-2026-010')).toBeInTheDocument())

    const row = screen.getByText('OS-2026-010').closest('tr')!
    expect(within(row).getByRole('link', { name: 'Ver' })).toHaveAttribute(
      'href',
      '/centro/ordens-de-servico/10',
    )
  })

  it('shows the Enviado/Respondido status labels', async () => {
    server.use(
      http.get('*/branches/:branchId/service_orders', () =>
        HttpResponse.json([
          serviceOrder({ id: 11, order_number: 'OS-2026-011', status: 'answered' }),
        ]),
      ),
    )
    renderPage()

    await waitFor(() => expect(screen.getByText('OS-2026-011')).toBeInTheDocument())
    expect(screen.getByText('Respondido')).toBeInTheDocument()
  })

  it('shows the empty message when the selected branch has no service orders', async () => {
    server.use(http.get('*/branches/:branchId/service_orders', () => HttpResponse.json([])))
    renderPage()

    expect(
      await screen.findByText('Nenhuma ordem de serviço enviada para esta filial.'),
    ).toBeInTheDocument()
  })

  it('does not claim there are no service orders while the branch list is still loading', async () => {
    let resolveBranches: () => void = () => {}
    // Signals once the handler is actually in flight and has captured the
    // real `resolveBranches` above — without it, calling `resolveBranches()`
    // right after `renderPage` races the async handler and can resolve a
    // stale no-op, leaving the query (and the test) hanging forever.
    const handlerReady = new Promise<void>((markReady) => {
      server.use(
        http.get('*/users/:firebaseId/branches', async () => {
          markReady()
          await new Promise<void>((resolve) => {
            resolveBranches = resolve
          })
          return HttpResponse.json(LOCAL_BRANCHES)
        }),
      )
    })
    renderPage()

    expect(
      screen.queryByText('Nenhuma ordem de serviço enviada para esta filial.'),
    ).not.toBeInTheDocument()

    await handlerReady
    resolveBranches()

    await waitFor(() => expect(screen.getByText('OS-2026-010')).toBeInTheDocument())
    expect(
      screen.queryByText('Nenhuma ordem de serviço enviada para esta filial.'),
    ).not.toBeInTheDocument()
  })
})
