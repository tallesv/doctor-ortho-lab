import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import CentroCreditsPage from './index'
import { useAuth } from '@/hooks/auth'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

const server = setupServer(
  http.get('*/users/:firebaseId', () => HttpResponse.json({ credit_amount: 40 })),
  http.get('*/users/:firebaseId/orders', () =>
    HttpResponse.json([
      {
        id: 1,
        quantity: 400,
        value: '10000.0',
        status: 'PAID',
        order_transaction: 'txn-1',
        created_at: '2026-09-20T12:00:00.000Z',
        updated_at: '2026-09-20T12:00:00.000Z',
      },
      {
        id: 2,
        quantity: 400,
        value: '10000.0',
        status: 'DECLINED',
        order_transaction: 'txn-2',
        created_at: '2026-09-21T12:00:00.000Z',
        updated_at: '2026-09-21T12:00:00.000Z',
      },
    ]),
  ),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

function renderPage() {
  mockedUseAuth.mockReturnValue({
    user: { uid: 'firebase_centro_1' } as never,
    role: 'documentation_center',
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <CentroCreditsPage />
    </QueryClientProvider>,
  )
}

describe('CentroCreditsPage', () => {
  it('shows the current credit balance', async () => {
    renderPage()
    expect(await screen.findByText('40')).toBeInTheDocument()
  })

  it('shows an error message when the balance fails to load', async () => {
    server.use(http.get('*/users/:firebaseId', () => new HttpResponse(null, { status: 500 })))
    renderPage()

    expect(
      await screen.findByText('Não foi possível carregar o saldo de créditos.'),
    ).toBeInTheDocument()
  })

  it('lists past orders with formatted date, currency, and status badges', async () => {
    renderPage()

    expect(await screen.findByText('Pago')).toBeInTheDocument()
    expect(screen.getByText('Recusado')).toBeInTheDocument()
    expect(screen.getAllByText('400')).toHaveLength(2)
    // Non-breaking space between "R$" and the amount — see the same note in
    // BuyCreditsModal.test.tsx's "shows the fixed package summary" test.
    expect(screen.getAllByText('R$ 10.000,00')).toHaveLength(2)
  })

  it('shows the empty message when there are no past orders', async () => {
    server.use(http.get('*/users/:firebaseId/orders', () => HttpResponse.json([])))
    renderPage()

    expect(await screen.findByText('Nenhuma compra realizada ainda.')).toBeInTheDocument()
  })

  it('shows an error message when the order history fails to load, independently of the balance', async () => {
    server.use(
      http.get('*/users/:firebaseId/orders', () => new HttpResponse(null, { status: 500 })),
    )
    renderPage()

    expect(await screen.findByText('40')).toBeInTheDocument()
    expect(
      await screen.findByText('Não foi possível carregar o histórico de compras.'),
    ).toBeInTheDocument()
  })

  it('opens the buy-credits modal', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Comprar Créditos' }))

    expect(screen.getByRole('dialog', { name: 'Comprar Créditos' })).toBeInTheDocument()
  })
})
