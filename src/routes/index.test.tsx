import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, afterAll } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import AppRoutes from './index'
import { useAuth } from '@/hooks/auth'
import { handlers } from '@/mocks/handlers'
import { serviceOrdersFixture, resetServiceOrdersFixture } from '@/mocks/data/serviceOrders'
import type { Role } from '@/@types'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: {} }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

// The OS routes below render pages that fetch on mount; the shared mock
// handlers back them so the route assertions see real page content. Branches
// now hits the real backend (no longer MSW-backed by `handlers`), so a local
// handler is added here too — without it, `onUnhandledRequest: 'error'` below
// would fire on every branches request and this safety net would go unused.
const server = setupServer(
  http.get('*/users/:firebaseId/branches', () => HttpResponse.json([])),
  http.get('*/users/:firebaseId/service_orders', () => HttpResponse.json([])),
  ...handlers,
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  resetServiceOrdersFixture()
})
afterAll(() => server.close())

function mockAuth(role: Role | null, uid = '1') {
  mockedUseAuth.mockReturnValue({
    user: role ? ({ uid } as never) : null,
    role,
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
}

// Routes that render a page backed by TanStack Query (e.g. /centro/filiais) need
// a provider in scope; wrapping every render keeps future route tests from
// tripping over "No QueryClient set".
function renderAt(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={queryClient}>
        <AppRoutes />
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

describe('AppRoutes', () => {
  beforeEach(() => {
    mockedUseAuth.mockReset()
  })

  it('redirects unauthenticated visitors from a protected route to /login', () => {
    mockAuth(null)
    renderAt('/centro')
    expect(screen.getByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
  })

  it('redirects an authenticated user away from /login to their role home', () => {
    mockAuth('admin')
    renderAt('/login')
    expect(screen.getByRole('heading', { name: 'Fila de Solicitações' })).toBeInTheDocument()
  })

  it('renders the admin page and admin sidebar when authenticated as admin', () => {
    mockAuth('admin')
    renderAt('/admin/relatorios')
    expect(screen.getByRole('heading', { name: 'Relatórios' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Fila de Solicitações/ })).toBeInTheDocument()
  })

  it("redirects an orthodontist away from an admin route to their own home", () => {
    mockAuth('orthodontist')
    renderAt('/admin')
    expect(screen.getByRole('heading', { name: 'Meus Relatórios' })).toBeInTheDocument()
  })

  it('redirects the root path to the role home', () => {
    mockAuth('documentation_center')
    renderAt('/')
    expect(screen.getByRole('heading', { name: 'Visão Geral' })).toBeInTheDocument()
  })

  it('matches /centro/ordens-de-servico/nova to the New OS page, not the :id detail route', async () => {
    mockAuth('documentation_center')
    renderAt('/centro/ordens-de-servico/nova')

    expect(
      await screen.findByRole('heading', {
        name: 'Assistente Automático - Perfil centro de documentação',
      }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Nova Solicitação' })).toBeInTheDocument()
    expect(screen.queryByText('Dados da requisição')).not.toBeInTheDocument()
  })

  it('renders the real OS detail page at /orto/:id for an orthodontist', async () => {
    // uid matches the fixture's orthodontist.firebase_id below — this test
    // exercises the "orthodontist viewing their own order" path, not the
    // ownership guard itself (see RealDetail/index.test.tsx for that).
    mockAuth('orthodontist', 'firebase_123456')
    server.use(
      http.get('*/service_orders/:id', () =>
        HttpResponse.json({
          id: 7,
          branch_id: 3,
          orthodontist_id: 1,
          order_number: 'OS-2026-007',
          status: 'sent',
          request_date: '2026-08-08',
          response_date: null,
          patient_name: 'Paciente Exemplo',
          age: 12,
          dentition: 'permanent',
          opinion: 'orthodontic',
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
        }),
      ),
    )
    renderAt('/orto/7')

    expect(
      await screen.findByRole('heading', {
        name: 'Assistente Automático - Filial Paulista',
      }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Dados da requisição' })).toBeInTheDocument()
  })

  it('renders the OS detail page at /admin/relatorios/:id for an admin', async () => {
    mockAuth('admin')
    const target = serviceOrdersFixture[0]
    renderAt(`/admin/relatorios/${target.id}`)

    expect(
      await screen.findByRole('heading', {
        name: `Assistente Automático - ${target.branchName}`,
      }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Dados da requisição' })).toBeInTheDocument()
  })
})
