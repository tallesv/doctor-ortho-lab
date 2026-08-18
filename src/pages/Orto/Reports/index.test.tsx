import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Routes, Route } from 'react-router'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import OrtoReportsPage from './index'
import { useAuth } from '@/hooks/auth'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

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

const MY_ORDERS = [serviceOrder({ id: 10, order_number: 'OS-2026-010' })]

let requestedUrls: string[] = []

const server = setupServer(
  http.get('*/users/:firebaseId/service_orders', ({ params, request }) => {
    requestedUrls.push(request.url)
    if (params.firebaseId === 'firebase_orto_1') return HttpResponse.json(MY_ORDERS)
    return HttpResponse.json([])
  }),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
beforeEach(() => {
  mockedUseAuth.mockReset()
  requestedUrls = []
})
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

function mockSignedInAs(uid: string | null) {
  mockedUseAuth.mockReturnValue({
    user: uid ? ({ uid } as never) : null,
    role: 'orthodontist',
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/orto']}>
        <Routes>
          <Route path="/orto" element={<OrtoReportsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('OrtoReportsPage', () => {
  it("shows the signed-in orthodontist's own service orders", async () => {
    mockSignedInAs('firebase_orto_1')
    renderPage()

    await waitFor(() => expect(screen.getByText('OS-2026-010')).toBeInTheDocument())
  })

  it('shows the branch name under a "Filial" column, not a documentation center name', async () => {
    mockSignedInAs('firebase_orto_1')
    renderPage()

    expect(await screen.findByText('Filial')).toBeInTheDocument()
    expect(screen.queryByText('Centro de Documentação')).not.toBeInTheDocument()

    const row = await screen.findByText('OS-2026-010').then((el) => el.closest('tr')!)
    expect(within(row).getByText('Filial Paulista')).toBeInTheDocument()
  })

  it('shows the Enviado/Respondido status label', async () => {
    mockSignedInAs('firebase_orto_1')
    server.use(
      http.get('*/users/:firebaseId/service_orders', () =>
        HttpResponse.json([serviceOrder({ id: 11, order_number: 'OS-2026-011', status: 'answered' })]),
      ),
    )
    renderPage()

    const row = await screen.findByText('OS-2026-011').then((el) => el.closest('tr')!)
    expect(within(row).getByText('Respondido')).toBeInTheDocument()
  })

  it('links "Ver" to the Orto OS detail route', async () => {
    mockSignedInAs('firebase_orto_1')
    renderPage()

    const row = await screen.findByText('OS-2026-010').then((el) => el.closest('tr')!)
    expect(within(row).getByRole('link', { name: 'Ver' })).toHaveAttribute('href', '/orto/10')
  })

  it('shows the empty-state message when the signed-in orthodontist has no service orders', async () => {
    mockSignedInAs('firebase_someone_else')
    renderPage()

    expect(await screen.findByText('Nenhum relatório encontrado.')).toBeInTheDocument()
  })

  it('shows the empty state and fetches nothing when the signed-in user has no uid, rather than leaking every orthodontist\'s orders', async () => {
    mockSignedInAs(null)
    renderPage()

    expect(await screen.findByText('Nenhum relatório encontrado.')).toBeInTheDocument()
    expect(requestedUrls.length).toBe(0)
  })
})
