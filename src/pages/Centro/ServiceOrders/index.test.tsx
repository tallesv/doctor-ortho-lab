import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import CentroServiceOrdersPage from './index'
import { useAuth } from '@/hooks/auth'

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
  http.get('*/users/:firebaseId', () => HttpResponse.json({ credit_amount: 42 })),
  // O sininho e o destaque de filial compartilham esta chamada; por padrão,
  // nada pendente, para os testes que não tratam de notificação.
  http.get('*/users/:firebaseId/notifications', () =>
    HttpResponse.json({
      unread_count: 0,
      unread_by_branch: {},
      unread_by_service_order: {},
      notifications: [],
    }),
  ),
  // marcar como lida é efeito colateral de abrir a filial; os testes que o
  // verificam substituem este handler para inspecionar o corpo enviado.
  http.post('*/users/:firebaseId/notifications/read_all', () => new HttpResponse(null, { status: 204 })),
)

/** Substitui a resposta padrão de notificações por uma com pendências. */
function withUnread(
  unreadByBranch: Record<string, number>,
  unreadByServiceOrder: Record<string, number> = {},
) {
  server.use(
    http.get('*/users/:firebaseId/notifications', () =>
      HttpResponse.json({
        unread_count: Object.values(unreadByBranch).reduce((total, n) => total + n, 0),
        unread_by_branch: unreadByBranch,
        unread_by_service_order: unreadByServiceOrder,
        notifications: [],
      }),
    ),
  )
}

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
  it('marks only the service order rows that have unread updates', async () => {
    const user = userEvent.setup()
    // branch-1 devolve só a OS-2026-010, de id 10
    withUnread({ 'branch-1': 1 }, { '10': 2 })
    renderPage()

    await user.click(await screen.findByRole('button', { name: /Unidade Matriz/ }))
    await waitFor(() => expect(screen.getByText('OS-2026-010')).toBeInTheDocument())

    expect(screen.getByRole('status', { name: '2 atualizações recentes' })).toBeInTheDocument()
  })

  it('leaves rows without updates unmarked', async () => {
    const user = userEvent.setup()
    withUnread({ 'branch-1': 1 }, { '999': 1 })
    renderPage()

    await user.click(await screen.findByRole('button', { name: /Unidade Matriz/ }))
    await waitFor(() => expect(screen.getByText('OS-2026-010')).toBeInTheDocument())

    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('offers sortable headers on the service order table', async () => {
    renderPage('/centro/ordens-de-servico?branchId=branch-1')

    await waitFor(() => expect(screen.getByText('OS-2026-010')).toBeInTheDocument())
    for (const header of ['Ordem de Serviço', 'Ortodontista', 'Enviado em', 'Status']) {
      expect(screen.getByRole('button', { name: new RegExp(header) })).toBeInTheDocument()
    }
  })

  it('records the chosen sort in the URL, keeping the selected branch', async () => {
    const user = userEvent.setup()
    renderPage('/centro/ordens-de-servico?branchId=branch-2')

    await waitFor(() => expect(screen.getByText('OS-2026-020')).toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: /Enviado em/ }))

    // continua na filial 2: a ordenação não derruba a seleção
    await waitFor(() => expect(screen.getByText('OS-2026-020')).toBeInTheDocument())
    expect(screen.queryByText('Nenhuma filial selecionada')).not.toBeInTheDocument()
  })

  it('highlights a branch that has unread updates, and leaves the others plain', async () => {
    withUnread({ 'branch-1': 2 })
    renderPage()

    const highlighted = await screen.findByRole('button', { name: /Unidade Matriz/ })
    expect(within(highlighted).getByLabelText('2 novidades')).toBeInTheDocument()
    expect(highlighted.className).toContain('border-amber-400')

    const plain = screen.getByRole('button', { name: 'Unidade Sul' })
    expect(plain.className).not.toContain('border-amber-400')
  })

  it('uses the singular wording for a single update', async () => {
    withUnread({ 'branch-2': 1 })
    renderPage()

    const highlighted = await screen.findByRole('button', { name: /Unidade Sul/ })
    expect(within(highlighted).getByLabelText('1 novidade')).toBeInTheDocument()
  })

  it('caps the branch counter at 9+', async () => {
    withUnread({ 'branch-1': 12 })
    renderPage()

    const highlighted = await screen.findByRole('button', { name: /Unidade Matriz/ })
    expect(within(highlighted).getByText('9+')).toBeInTheDocument()
  })

  it('marks the branch notifications read when that branch is opened', async () => {
    const user = userEvent.setup()
    withUnread({ 'branch-1': 2 })

    let readAllBody: unknown
    server.use(
      http.post('*/users/:firebaseId/notifications/read_all', async ({ request }) => {
        readAllBody = await request.json()
        return new HttpResponse(null, { status: 204 })
      }),
    )

    renderPage()
    await user.click(await screen.findByRole('button', { name: /Unidade Matriz/ }))

    await waitFor(() => expect(readAllBody).toEqual({ branch_id: 'branch-1' }))
  })

  it('does not call read_all for a branch with nothing unread', async () => {
    const user = userEvent.setup()
    const readAll = vi.fn()
    server.use(
      http.post('*/users/:firebaseId/notifications/read_all', () => {
        readAll()
        return new HttpResponse(null, { status: 204 })
      }),
    )

    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Unidade Sul' }))

    await waitFor(() => expect(screen.getByText('OS-2026-020')).toBeInTheDocument())
    expect(readAll).not.toHaveBeenCalled()
  })

  it('shows the branch cards, no default selection, and no new-OS button on first render, but does show the account credit balance', async () => {
    renderPage()

    expect(await screen.findByRole('button', { name: 'Unidade Matriz' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Unidade Sul' })).toBeInTheDocument()

    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '+ Nova Ordem de Serviço' })).not.toBeInTheDocument()
    expect(await screen.findByText('42')).toBeInTheDocument()
  })

  it('links to the Créditos page from the balance box', async () => {
    renderPage()

    expect(await screen.findByRole('link', { name: 'Comprar créditos' })).toHaveAttribute(
      'href',
      '/centro/creditos',
    )
  })

  it('shows a placeholder when no branch is selected, which clears once one is', async () => {
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByText('Nenhuma filial selecionada')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Escolha uma das filiais acima para visualizar as ordens de serviço enviadas e criar novas solicitações.',
      ),
    ).toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: 'Unidade Matriz' }))

    await waitFor(() => expect(screen.getByText('OS-2026-010')).toBeInTheDocument())
    expect(screen.queryByText('Nenhuma filial selecionada')).not.toBeInTheDocument()
  })

  it('shows the FILIAIS label and helper text', async () => {
    renderPage()

    expect(await screen.findByText('FILIAIS')).toBeInTheDocument()
    expect(
      screen.getByText('Selecione uma filial para ver e criar suas ordens de serviço.'),
    ).toBeInTheDocument()
  })

  it('selects a branch on card click and lists only its service orders', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Unidade Matriz' }))

    await waitFor(() => expect(screen.getByText('OS-2026-010')).toBeInTheDocument())
    expect(screen.queryByText('OS-2026-020')).not.toBeInTheDocument()
  })

  it('keeps showing the account credit balance and shows the new-OS button once a branch is selected', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('42')
    await user.click(await screen.findByRole('button', { name: 'Unidade Matriz' }))

    expect(screen.getByText('42')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '+ Nova Ordem de Serviço' })).toHaveAttribute(
      'href',
      '/centro/ordens-de-servico/nova?branchId=branch-1',
    )
  })

  it('does not show a "Não visualizado" badge (no such field on the real backend)', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Unidade Matriz' }))

    await waitFor(() => expect(screen.getByText('OS-2026-010')).toBeInTheDocument())
    expect(screen.queryByText('Não visualizado')).not.toBeInTheDocument()
  })

  it('switches branches via the cards and reloads the list', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Unidade Matriz' }))
    await waitFor(() => expect(screen.getByText('OS-2026-010')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Unidade Sul' }))

    await waitFor(() => expect(screen.getByText('OS-2026-020')).toBeInTheDocument())
    expect(screen.queryByText('OS-2026-010')).not.toBeInTheDocument()
  })

  it('preselects the branch from the URL and shows its orders', async () => {
    renderPage('/centro/ordens-de-servico?branchId=branch-2')

    await waitFor(() => expect(screen.getByText('OS-2026-020')).toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Unidade Sul' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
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
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Unidade Matriz' }))
    await waitFor(() => expect(screen.getByText('OS-2026-010')).toBeInTheDocument())

    const row = screen.getByText('OS-2026-010').closest('tr')!
    expect(within(row).getByRole('link', { name: 'Ver' })).toHaveAttribute(
      'href',
      '/centro/ordens-de-servico/10',
    )
  })

  it('shows the Enviado/Respondido status labels', async () => {
    const user = userEvent.setup()
    server.use(
      http.get('*/branches/:branchId/service_orders', () =>
        HttpResponse.json([
          serviceOrder({ id: 11, order_number: 'OS-2026-011', status: 'answered' }),
        ]),
      ),
    )
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Unidade Matriz' }))

    await waitFor(() => expect(screen.getByText('OS-2026-011')).toBeInTheDocument())
    expect(screen.getByText('Respondido')).toBeInTheDocument()
  })

  it('shows the empty message when the selected branch has no service orders', async () => {
    const user = userEvent.setup()
    server.use(http.get('*/branches/:branchId/service_orders', () => HttpResponse.json([])))
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Unidade Matriz' }))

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
    const user = userEvent.setup()
    renderPage()

    await handlerReady
    resolveBranches()

    await user.click(await screen.findByRole('button', { name: 'Unidade Matriz' }))

    await waitFor(() => expect(screen.getByText('OS-2026-010')).toBeInTheDocument())
    expect(
      screen.queryByText('Nenhuma ordem de serviço enviada para esta filial.'),
    ).not.toBeInTheDocument()
  })
})
