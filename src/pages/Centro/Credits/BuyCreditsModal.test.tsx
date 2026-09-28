import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import BuyCreditsModal from './BuyCreditsModal'
import { useAuth } from '@/hooks/auth'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

function rawOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: 501,
    quantity: 400,
    value: '10000.0',
    status: 'PAID',
    order_transaction: 'txn-1',
    created_at: '2026-09-23T00:00:00.000Z',
    updated_at: '2026-09-23T00:00:00.000Z',
    ...overrides,
  }
}

const server = setupServer(
  http.get('*/users/:firebaseId', () => HttpResponse.json({ credit_amount: 10, discount: 0 })),
  http.post('*/users/:firebaseId/orders', () => HttpResponse.json(rawOrder())),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  delete (window as { PagSeguro?: unknown }).PagSeguro
})
afterAll(() => server.close())

function renderModal(onClose = vi.fn()) {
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
      <BuyCreditsModal open onClose={onClose} />
    </QueryClientProvider>,
  )
}

async function fillValidCard(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Número do cartão'), '1234567890123456')
  await user.type(screen.getByLabelText('Nome no cartão'), 'Maria Silva')
  await user.type(screen.getByLabelText('CPF do titular do cartão'), '12345678901')
  await user.selectOptions(screen.getByLabelText('Mês'), '01')
  await user.selectOptions(screen.getByLabelText('Ano'), String(new Date().getFullYear()))
  await user.type(screen.getByLabelText('CVV'), '123')
}

describe('BuyCreditsModal', () => {
  beforeEach(() => {
    window.PagSeguro = {
      encryptCard: vi.fn().mockResolvedValue({ encryptedCard: 'encrypted-value' }),
    }
  })

  it('shows the card preview with placeholders before anything is typed', () => {
    const { container } = renderModal()

    expect(screen.getByText('•••• •••• •••• ••••')).toBeInTheDocument()
    expect(screen.getByText('NOME COMPLETO')).toBeInTheDocument()
    expect(screen.getByText('••/••')).toBeInTheDocument()
    expect(container.querySelector('.rccs__card--unknown')).not.toBeNull()
  })

  it('updates the card preview live as the card number, holder, and expiry are entered', async () => {
    const user = userEvent.setup()
    const { container } = renderModal()

    await user.type(screen.getByLabelText('Número do cartão'), '4111111111111111')
    await user.type(screen.getByLabelText('Nome no cartão'), 'Maria Silva')
    await user.selectOptions(screen.getByLabelText('Mês'), '01')
    await user.selectOptions(screen.getByLabelText('Ano'), '2030')

    expect(screen.getByText('4111 1111 1111 1111')).toBeInTheDocument()
    expect(screen.getByText('Maria Silva')).toBeInTheDocument()
    expect(screen.getByText('01/30')).toBeInTheDocument()
    expect(container.querySelector('.rccs__card--visa')).not.toBeNull()
  })

  it('shows the fixed package summary when the account has no discount', async () => {
    renderModal()
    // Intl.NumberFormat('pt-BR', { currency: 'BRL' }) inserts a NON-BREAKING
    // space ( ) between "R$" and the amount, not a regular space —
    // verified via `node -e "..."` against this exact formatter/locale.
    expect(await screen.findByText('400 créditos — R$ 10.000,00')).toBeInTheDocument()
  })

  it('shows all three credit package options, with 400 selected by default', async () => {
    renderModal()

    const option400 = await screen.findByRole('radio', { name: /400 créditos/ })
    const option800 = screen.getByRole('radio', { name: /800 créditos/ })
    const option1200 = screen.getByRole('radio', { name: /1200 créditos/ })

    expect(option400).toBeChecked()
    expect(option800).not.toBeChecked()
    expect(option1200).not.toBeChecked()
    expect(screen.getByText('R$ 20.000,00')).toBeInTheDocument()
    expect(screen.getByText('R$ 30.000,00')).toBeInTheDocument()
  })

  it('updates the summary total when a different package is selected', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.click(await screen.findByRole('radio', { name: /800 créditos/ }))

    expect(screen.getByText('800 créditos — R$ 20.000,00')).toBeInTheDocument()
  })

  it('sends the selected package quantity and value', async () => {
    const user = userEvent.setup()
    let capturedBody: { order?: { quantity: number; value: number } } | null = null
    server.use(
      http.post('*/users/:firebaseId/orders', async ({ request }) => {
        capturedBody = (await request.json()) as typeof capturedBody
        return HttpResponse.json(rawOrder({ quantity: 1200, value: '30000.0' }))
      }),
    )
    renderModal()

    await user.click(await screen.findByRole('radio', { name: /1200 créditos/ }))
    await fillValidCard(user)
    await user.click(screen.getByRole('button', { name: 'Confirmar compra' }))

    await waitFor(() =>
      expect(capturedBody).toMatchObject({ order: { quantity: 1200, value: 30000 } }),
    )
  })

  it('applies the account discount to whichever package is selected', async () => {
    const user = userEvent.setup()
    server.use(
      http.get('*/users/:firebaseId', () => HttpResponse.json({ credit_amount: 10, discount: 15 })),
    )
    renderModal()

    await user.click(await screen.findByRole('radio', { name: /800 créditos/ }))

    expect(await screen.findByText(/Desconto de 15% aplicado/)).toBeInTheDocument()
    // "R$ 20.000,00" appears twice: the 800-credit package card's own price
    // label, and the struck-through original price in the discount summary.
    expect(screen.getAllByText('R$ 20.000,00')).toHaveLength(2)
    expect(screen.getByText('R$ 17.000,00')).toBeInTheDocument()
  })

  it('shows the discounted price when the account has a discount', async () => {
    server.use(
      http.get('*/users/:firebaseId', () => HttpResponse.json({ credit_amount: 10, discount: 15 })),
    )
    renderModal()

    expect(await screen.findByText(/Desconto de 15% aplicado/)).toBeInTheDocument()
    // "R$ 10.000,00" appears twice: the 400-credit package card's own price
    // label, and the struck-through original price in the discount summary.
    expect(screen.getAllByText('R$ 10.000,00')).toHaveLength(2)
    expect(screen.getByText('R$ 8.500,00')).toBeInTheDocument()
  })

  it('sends the discounted value in the order body, with quantity unchanged', async () => {
    const user = userEvent.setup()
    server.use(
      http.get('*/users/:firebaseId', () => HttpResponse.json({ credit_amount: 10, discount: 15 })),
    )
    let capturedBody: { order?: { quantity: number; value: number } } | null = null
    server.use(
      http.post('*/users/:firebaseId/orders', async ({ request }) => {
        capturedBody = (await request.json()) as typeof capturedBody
        return HttpResponse.json(rawOrder())
      }),
    )
    renderModal()

    await screen.findByText(/Desconto de 15% aplicado/)
    await fillValidCard(user)
    await user.click(screen.getByRole('button', { name: 'Confirmar compra' }))

    await waitFor(() =>
      expect(capturedBody).toMatchObject({ order: { quantity: 400, value: 8500 } }),
    )
  })

  it('shows a validation error for a short card number', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.type(screen.getByLabelText('Número do cartão'), '1234')
    await user.click(screen.getByRole('button', { name: 'Confirmar compra' }))

    expect(await screen.findByText('Cartão inválido.')).toBeInTheDocument()
  })

  it('shows a validation error when the cardholder name is missing', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.click(screen.getByRole('button', { name: 'Confirmar compra' }))

    expect(await screen.findByText('Digite o nome no cartão.')).toBeInTheDocument()
  })

  it('shows a validation error for an invalid CPF', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.type(screen.getByLabelText('CPF do titular do cartão'), '123')
    await user.click(screen.getByRole('button', { name: 'Confirmar compra' }))

    expect(await screen.findByText('CPF incorreto.')).toBeInTheDocument()
  })

  it('shows a validation error for an invalid CVV', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.type(screen.getByLabelText('CVV'), '12')
    await user.click(screen.getByRole('button', { name: 'Confirmar compra' }))

    expect(await screen.findByText('CVV inválido.')).toBeInTheDocument()
  })

  it('sends the hardcoded quantity and value regardless of form state', async () => {
    const user = userEvent.setup()
    let capturedBody: { order?: { quantity: number; value: number } } | null = null
    server.use(
      http.post('*/users/:firebaseId/orders', async ({ request }) => {
        capturedBody = (await request.json()) as typeof capturedBody
        return HttpResponse.json(rawOrder())
      }),
    )
    renderModal()

    await fillValidCard(user)
    await user.click(screen.getByRole('button', { name: 'Confirmar compra' }))

    await waitFor(() =>
      expect(capturedBody).toMatchObject({ order: { quantity: 400, value: 10000 } }),
    )
  })

  it('closes the modal when the order is PAID', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    renderModal(onClose)

    await fillValidCard(user)
    await user.click(screen.getByRole('button', { name: 'Confirmar compra' }))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('shows an inline error and does not close when the order is DECLINED', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    server.use(
      http.post('*/users/:firebaseId/orders', () =>
        HttpResponse.json(rawOrder({ status: 'DECLINED' })),
      ),
    )
    renderModal(onClose)

    await fillValidCard(user)
    await user.click(screen.getByRole('button', { name: 'Confirmar compra' }))

    expect(
      await screen.findByText(
        'Pagamento recusado. Verifique os dados do cartão e tente novamente.',
      ),
    ).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('shows the same inline error when card encryption fails, and does not create an order', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    let orderCreateCalled = false
    server.use(
      http.post('*/users/:firebaseId/orders', () => {
        orderCreateCalled = true
        return HttpResponse.json(rawOrder())
      }),
    )
    window.PagSeguro = { encryptCard: vi.fn().mockRejectedValue(new Error('encryption failed')) }
    renderModal(onClose)

    await fillValidCard(user)
    await user.click(screen.getByRole('button', { name: 'Confirmar compra' }))

    expect(
      await screen.findByText(
        'Pagamento recusado. Verifique os dados do cartão e tente novamente.',
      ),
    ).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    expect(orderCreateCalled).toBe(false)
  })
})
