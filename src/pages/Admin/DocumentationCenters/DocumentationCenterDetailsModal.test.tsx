import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import DocumentationCenterDetailsModal from './DocumentationCenterDetailsModal'
import type { RealUser } from '@/@types'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))

const CENTER: RealUser = {
  id: '1',
  name: 'OrtoDoc Imagem',
  email: 'contato@ortodocimagem.com',
  firebaseId: 'firebase_center_1',
  userType: 'documentation_center',
}

const server = setupServer(
  http.get('*/users/:firebaseId', () =>
    HttpResponse.json({
      credit_amount: 42,
      specialty: '',
      street: '',
      number: '',
      neighborhood: '',
      city: '',
      state: '',
      postal_code: '',
    }),
  ),
  http.get('*/users/:firebaseId/branches', () => HttpResponse.json([])),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

function renderModal(center: RealUser | null, onClose = vi.fn()) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <DocumentationCenterDetailsModal center={center} onClose={onClose} />
    </QueryClientProvider>,
  )
}

describe('DocumentationCenterDetailsModal', () => {
  it('renders nothing when no center is selected', () => {
    renderModal(null)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows the name and email immediately, without waiting on any fetch', () => {
    renderModal(CENTER)

    expect(screen.getByRole('dialog', { name: 'OrtoDoc Imagem' })).toBeInTheDocument()
    expect(screen.getByText('contato@ortodocimagem.com')).toBeInTheDocument()
  })

  it('shows the credit balance and specialty once loaded', async () => {
    server.use(
      http.get('*/users/:firebaseId', () =>
        HttpResponse.json({
          credit_amount: 42,
          specialty: 'Ortodontia',
          street: '',
          number: '',
          neighborhood: '',
          city: '',
          state: '',
          postal_code: '',
        }),
      ),
    )
    renderModal(CENTER)

    expect(await screen.findByText('42')).toBeInTheDocument()
    expect(screen.getByText('Ortodontia')).toBeInTheDocument()
  })

  it('shows N/A for blank specialty and address fields', async () => {
    renderModal(CENTER)

    expect(await screen.findByText('42')).toBeInTheDocument()
    expect(screen.getAllByText('N/A').length).toBeGreaterThan(0)
  })

  it('shows the formatted address once loaded', async () => {
    server.use(
      http.get('*/users/:firebaseId', () =>
        HttpResponse.json({
          credit_amount: 0,
          specialty: '',
          street: 'Av. Paulista',
          number: '1000',
          neighborhood: 'Bela Vista',
          city: 'São Paulo',
          state: 'SP',
          postal_code: '01310100',
        }),
      ),
    )
    renderModal(CENTER)

    expect(await screen.findByText('Av. Paulista')).toBeInTheDocument()
    expect(screen.getByText('1000')).toBeInTheDocument()
    expect(screen.getByText('Bela Vista')).toBeInTheDocument()
    expect(screen.getByText('São Paulo')).toBeInTheDocument()
    expect(screen.getByText('SP')).toBeInTheDocument()
    expect(screen.getByText('01310-100')).toBeInTheDocument()
  })

  it('shows an error message when the details request fails', async () => {
    server.use(http.get('*/users/:firebaseId', () => new HttpResponse(null, { status: 500 })))
    renderModal(CENTER)

    expect(
      await screen.findByText('Não foi possível carregar os dados do centro.'),
    ).toBeInTheDocument()
  })

  it('lists the branches once loaded', async () => {
    server.use(
      http.get('*/users/:firebaseId/branches', () =>
        HttpResponse.json([
          { id: '10', documentation_center_id: '1', name: 'Filial Centro', created_at: '2026-02-01T00:00:00.000Z' },
        ]),
      ),
    )
    renderModal(CENTER)

    expect(await screen.findByText('Filial Centro')).toBeInTheDocument()
  })

  it('shows an empty message when the center has no branches', async () => {
    renderModal(CENTER)

    expect(await screen.findByText('Nenhuma filial cadastrada.')).toBeInTheDocument()
  })

  it('shows an error message when the branches request fails, independently of the details section', async () => {
    server.use(
      http.get('*/users/:firebaseId/branches', () => new HttpResponse(null, { status: 500 })),
    )
    renderModal(CENTER)

    expect(await screen.findByText('42')).toBeInTheDocument()
    expect(
      await screen.findByText('Não foi possível carregar as filiais.'),
    ).toBeInTheDocument()
  })
})
