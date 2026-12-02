import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import AdminQueuePage from './index'
import { useAuth } from '@/hooks/auth'
import i18n from '@/config/i18n'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/hooks/auth')
vi.mock('@/pages/Admin/Evaluations/EvaluationsTable', () => ({
  default: () => <div>evaluations-table</div>,
}))

const RAW_SERVICE_ORDERS = [
  {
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
  },
  {
    id: 7,
    branch_id: 5,
    orthodontist_id: 2,
    order_number: 'OS-2026-007',
    status: 'answered',
    request_date: '2026-08-10',
    response_date: '2026-08-12',
    patient_name: 'João Souza',
    age: 22,
    dentition: 'permanent',
    opinion: 'orthodontic',
    upper_arch: null,
    lower_arch: null,
    profile_teleradiography: null,
    created_at: '2026-08-10T10:00:00.000Z',
    updated_at: '2026-08-12T10:00:00.000Z',
    branch: { id: 5, documentation_center_id: 4, name: 'Filial Vila Mariana' },
    orthodontist: {
      id: 2,
      name: 'Dra. Ana Paula',
      email: 'ana.paula@clinicabr.com',
      phone_number: '(11) 98888-8888',
      specialty: 'Ortodontia',
      firebase_id: 'firebase_789',
    },
  },
]

function makeManyOrders(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: 100 + i,
    branch_id: 1,
    orthodontist_id: 1,
    order_number: `OS-2026-${String(100 + i).padStart(3, '0')}`,
    status: 'sent',
    request_date: '2026-01-01',
    response_date: null,
    patient_name: 'Paciente Teste',
    age: 20,
    dentition: 'permanent',
    opinion: 'orthodontic',
    upper_arch: null,
    lower_arch: null,
    profile_teleradiography: null,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    branch: { id: 1, documentation_center_id: 1, name: 'Filial Teste' },
    orthodontist: {
      id: 1,
      name: 'Dr. Teste',
      email: 'teste@clinicabr.com',
      phone_number: '(11) 90000-0000',
      specialty: 'Ortodontia',
      firebase_id: 'firebase_teste',
    },
  }))
}

const server = setupServer(
  http.get('*/service_orders', () => HttpResponse.json(RAW_SERVICE_ORDERS)),
  // Sem pendências por padrão; os testes da bolinha substituem este handler.
  http.get('*/users/:firebaseId/notifications', () =>
    HttpResponse.json({
      unread_count: 0,
      unread_by_branch: {},
      unread_by_service_order: {},
      notifications: [],
    }),
  ),
)

function withUnreadServiceOrders(unreadByServiceOrder: Record<string, number>) {
  server.use(
    http.get('*/users/:firebaseId/notifications', () =>
      HttpResponse.json({
        unread_count: Object.values(unreadByServiceOrder).reduce((total, n) => total + n, 0),
        unread_by_branch: {},
        unread_by_service_order: unreadByServiceOrder,
        notifications: [],
      }),
    ),
  )
}

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

function LocationDisplay() {
  const location = useLocation()
  return <div data-testid="location">{location.pathname + location.search}</div>
}

function renderPage(initialEntries = ['/admin?tab=service-orders']) {
  vi.mocked(useAuth).mockReturnValue({
    user: { uid: 'firebase_admin' } as never,
    role: 'admin',
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>
          <Route path="/admin" element={<AdminQueuePage />} />
        </Routes>
        <LocationDisplay />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('AdminQueuePage', () => {
  it('opens on the Avaliações tab by default', () => {
    renderPage(['/admin'])
    expect(screen.getByRole('tab', { name: 'Avaliações', selected: true })).toBeInTheDocument()
    expect(screen.getByText('evaluations-table')).toBeInTheDocument()
    expect(screen.queryByText('OS-2026-001')).not.toBeInTheDocument()
  })

  it('switches to the service orders table and back, clearing sort and page', async () => {
    const user = userEvent.setup()
    renderPage(['/admin?sortBy=createdAt&sortOrder=asc&page=2'])
    await user.click(screen.getByRole('tab', { name: 'Ordens de Serviço' }))
    expect(await screen.findByText('OS-2026-001')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/admin?tab=service-orders')
    expect(screen.getByTestId('location')).not.toHaveTextContent('sortBy')
    await user.click(screen.getByRole('tab', { name: 'Avaliações' }))
    expect(screen.getByText('evaluations-table')).toBeInTheDocument()
    expect(screen.getByTestId('location')).not.toHaveTextContent('tab=')
  })

  it('marks the rows whose service order has unread updates', async () => {
    withUnreadServiceOrders({ '3': 1 })
    renderPage()

    expect(await screen.findByRole('status', { name: '1 atualização recente' })).toBeInTheDocument()
  })

  it('leaves the queue unmarked when nothing is unread', async () => {
    renderPage()

    await waitFor(() => expect(screen.getByText('OS-2026-001')).toBeInTheDocument())
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('offers sortable headers for every meaningful column', async () => {
    renderPage()

    await waitFor(() => expect(screen.getByText('OS-2026-001')).toBeInTheDocument())
    for (const header of [
      'Filial',
      'Ortodontista',
      'Ordem de Serviço',
      'Status',
      'Criado em',
      'Atualizado em',
    ]) {
      expect(screen.getByRole('button', { name: new RegExp(header) })).toBeInTheDocument()
    }
  })

  it('records a newly sortable column in the URL', async () => {
    const user = userEvent.setup()
    renderPage()

    await waitFor(() => expect(screen.getByText('OS-2026-001')).toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: /Ortodontista/ }))

    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent('sortBy=orthodontist'),
    )
    expect(screen.getByTestId('location')).toHaveTextContent('sortOrder=asc')
  })

  it('shows a loading state before the orders arrive', () => {
    renderPage()
    expect(screen.getByText('Carregando...')).toBeInTheDocument()
  })

  it('lists every order across every branch, unfiltered', async () => {
    renderPage()

    for (const os of RAW_SERVICE_ORDERS) {
      await waitFor(() => expect(screen.getByText(os.order_number)).toBeInTheDocument())
    }
  })

  it('shows Filial and Ortodontista for each order, and no Centro column', async () => {
    renderPage()

    const target = RAW_SERVICE_ORDERS[0]
    await waitFor(() => expect(screen.getByText(target.order_number)).toBeInTheDocument())

    const row = screen.getByText(target.order_number).closest('tr')!
    expect(within(row).getByText(target.branch.name)).toBeInTheDocument()
    expect(within(row).getByText(target.orthodontist.name)).toBeInTheDocument()
    expect(screen.queryByText('Centro')).not.toBeInTheDocument()
  })

  it('shows the real 2-state status label for sent and answered orders', async () => {
    renderPage()

    const sent = RAW_SERVICE_ORDERS[0]
    const answered = RAW_SERVICE_ORDERS[1]
    await waitFor(() => expect(screen.getByText(sent.order_number)).toBeInTheDocument())

    const sentRow = screen.getByText(sent.order_number).closest('tr')!
    expect(within(sentRow).getByText('Enviado')).toBeInTheDocument()

    const answeredRow = screen.getByText(answered.order_number).closest('tr')!
    expect(within(answeredRow).getByText('Respondido')).toBeInTheDocument()
  })

  it('links "Ver" to the Admin OS detail route using the real id', async () => {
    renderPage()

    const target = RAW_SERVICE_ORDERS[0]
    await waitFor(() => expect(screen.getByText(target.order_number)).toBeInTheDocument())

    const row = screen.getByText(target.order_number).closest('tr')!
    expect(within(row).getByRole('link', { name: 'Ver' })).toHaveAttribute(
      'href',
      `/admin/relatorios/${target.id}`,
    )
  })

  it('shows an error message when the request fails', async () => {
    server.use(http.get('*/service_orders', () => new HttpResponse(null, { status: 500 })))
    renderPage()

    expect(
      await screen.findByText('Não foi possível carregar as ordens de serviço.'),
    ).toBeInTheDocument()
  })

  it('shows an empty state when there are no orders', async () => {
    server.use(http.get('*/service_orders', () => HttpResponse.json([])))
    renderPage()

    expect(
      await screen.findByText('Nenhuma ordem de serviço encontrada.'),
    ).toBeInTheDocument()
  })

  it('shows Criado em and Atualizado em for each order, formatted as date and time', async () => {
    renderPage()

    const target = RAW_SERVICE_ORDERS[0]
    await waitFor(() => expect(screen.getByText(target.order_number)).toBeInTheDocument())

    const row = screen.getByText(target.order_number).closest('tr')!
    expect(within(row).getAllByText('08/08/2026, 07:00')).toHaveLength(2)
  })

  it('sorts by Criado em ascending, then descending, on header clicks', async () => {
    const user = userEvent.setup()
    renderPage()

    await waitFor(() =>
      expect(screen.getByText(RAW_SERVICE_ORDERS[0].order_number)).toBeInTheDocument(),
    )

    await user.click(screen.getByRole('button', { name: /Criado em/ }))
    let orderNumberCells = screen.getAllByText(/^OS-2026-/)
    expect(orderNumberCells[0]).toHaveTextContent('OS-2026-001')
    expect(orderNumberCells[1]).toHaveTextContent('OS-2026-007')

    await user.click(screen.getByRole('button', { name: /Criado em/ }))
    orderNumberCells = screen.getAllByText(/^OS-2026-/)
    expect(orderNumberCells[0]).toHaveTextContent('OS-2026-007')
    expect(orderNumberCells[1]).toHaveTextContent('OS-2026-001')
  })

  it('defaults to Atualizado em descending, listing the most recently updated order first', async () => {
    renderPage()

    await waitFor(() =>
      expect(screen.getByText(RAW_SERVICE_ORDERS[0].order_number)).toBeInTheDocument(),
    )

    const orderNumberCells = screen.getAllByText(/^OS-2026-/)
    expect(orderNumberCells[0]).toHaveTextContent('OS-2026-007')
    expect(orderNumberCells[1]).toHaveTextContent('OS-2026-001')
  })

  it('reads the initial sort from sortBy/sortOrder query params', async () => {
    renderPage(['/admin?tab=service-orders&sortBy=createdAt&sortOrder=asc'])

    await waitFor(() =>
      expect(screen.getByText(RAW_SERVICE_ORDERS[0].order_number)).toBeInTheDocument(),
    )

    const orderNumberCells = screen.getAllByText(/^OS-2026-/)
    expect(orderNumberCells[0]).toHaveTextContent('OS-2026-001')
    expect(orderNumberCells[1]).toHaveTextContent('OS-2026-007')
  })

  it('writes sortBy and sortOrder into the URL when a sortable header is clicked', async () => {
    const user = userEvent.setup()
    renderPage()

    await waitFor(() =>
      expect(screen.getByText(RAW_SERVICE_ORDERS[0].order_number)).toBeInTheDocument(),
    )

    await user.click(screen.getByRole('button', { name: /Criado em/ }))

    expect(screen.getByTestId('location')).toHaveTextContent('sortBy=createdAt')
    expect(screen.getByTestId('location')).toHaveTextContent('sortOrder=asc')
  })

  it('shows English column headers when the language is en', async () => {
    await i18n.changeLanguage('en')
    try {
      renderPage()
      await waitFor(() => expect(screen.getByText('Filial Paulista')).toBeInTheDocument())
      for (const name of ['Branch', 'Orthodontist', 'Service order', 'Created on', 'Last updated']) {
        expect(screen.getByRole('button', { name: new RegExp(name) })).toBeInTheDocument()
      }
    } finally {
      cleanup()
      await i18n.changeLanguage('pt-BR')
    }
  })

  describe('pagination via the page query param', () => {
    it('reads the initial page from the page query param', async () => {
      server.use(http.get('*/service_orders', () => HttpResponse.json(makeManyOrders(15))))
      renderPage(['/admin?tab=service-orders&page=2'])

      await waitFor(() => expect(screen.getByText('Página 2 de 2')).toBeInTheDocument())
      expect(screen.getByText(/Mostrando 11–15 de 15/)).toBeInTheDocument()
    })

    it('writes the page into the URL when Próxima is clicked', async () => {
      const user = userEvent.setup()
      server.use(http.get('*/service_orders', () => HttpResponse.json(makeManyOrders(15))))
      renderPage()

      await waitFor(() => expect(screen.getByText('Página 1 de 2')).toBeInTheDocument())

      await user.click(screen.getByRole('button', { name: 'Próxima' }))

      expect(screen.getByTestId('location')).toHaveTextContent('page=2')
      expect(screen.getByText('Página 2 de 2')).toBeInTheDocument()
    })

    it('resets the page to 1 in the URL when a sortable header is clicked while on a later page', async () => {
      const user = userEvent.setup()
      server.use(http.get('*/service_orders', () => HttpResponse.json(makeManyOrders(15))))
      renderPage(['/admin?tab=service-orders&page=2'])

      await waitFor(() => expect(screen.getByText('Página 2 de 2')).toBeInTheDocument())

      await user.click(screen.getByRole('button', { name: /Criado em/ }))

      expect(screen.getByTestId('location')).toHaveTextContent('page=1')
      expect(screen.getByText('Página 1 de 2')).toBeInTheDocument()
    })
  })
})
