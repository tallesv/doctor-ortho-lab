import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Routes, Route } from 'react-router'
import { setupServer } from 'msw/node'
import OrtoReportsPage from './index'
import { useAuth } from '@/hooks/auth'
import { serviceOrdersHandlers } from '@/mocks/handlers/serviceOrders'
import { serviceOrdersFixture, resetServiceOrdersFixture } from '@/mocks/data/serviceOrders'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

const server = setupServer(...serviceOrdersHandlers)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
beforeEach(() => {
  mockedUseAuth.mockReset()
})
afterEach(() => {
  server.resetHandlers()
  resetServiceOrdersFixture()
})
afterAll(() => server.close())

function mockSignedInAs(email: string | null) {
  mockedUseAuth.mockReturnValue({
    user: { email } as never,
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
  it("shows only the signed-in orthodontist's own service orders", async () => {
    const mine = serviceOrdersFixture[0]
    const someoneElses = serviceOrdersFixture.find(
      (os) => os.orthodontistEmail !== mine.orthodontistEmail,
    )!
    mockSignedInAs(mine.orthodontistEmail)
    renderPage()

    await waitFor(() => expect(screen.getByText(mine.number)).toBeInTheDocument())
    expect(screen.queryByText(someoneElses.number)).not.toBeInTheDocument()
  })

  it('shows the Center-facing 2-state status label, not the admin 3-state one', async () => {
    const mine = serviceOrdersFixture.find((os) => os.status === 'concluida')!
    mockSignedInAs(mine.orthodontistEmail)
    renderPage()

    const row = await screen.findByText(mine.number).then((el) => el.closest('tr')!)
    expect(within(row).getByText('Respondido')).toBeInTheDocument()
    expect(within(row).queryByText('Concluída')).not.toBeInTheDocument()
  })

  it('links "Ver" to the Orto OS detail route', async () => {
    const mine = serviceOrdersFixture[0]
    mockSignedInAs(mine.orthodontistEmail)
    renderPage()

    const row = await screen.findByText(mine.number).then((el) => el.closest('tr')!)
    expect(within(row).getByRole('link', { name: 'Ver' })).toHaveAttribute(
      'href',
      `/orto/${mine.id}`,
    )
  })

  it('shows the empty-state message when no service order matches the signed-in email', async () => {
    mockSignedInAs('nobody@example.com')
    renderPage()

    expect(await screen.findByText('Nenhum relatório encontrado.')).toBeInTheDocument()
  })

  it('shows the empty state and fetches nothing when the signed-in user has no email, rather than leaking every orthodontist\'s orders', async () => {
    const requestedUrls: string[] = []
    server.events.on('request:start', ({ request }) => requestedUrls.push(request.url))

    mockSignedInAs(null)
    renderPage()

    expect(await screen.findByText('Nenhum relatório encontrado.')).toBeInTheDocument()
    for (const os of serviceOrdersFixture) {
      expect(screen.queryByText(os.number)).not.toBeInTheDocument()
    }
    expect(requestedUrls.some((url) => url.includes('/service-orders'))).toBe(false)
  })
})
