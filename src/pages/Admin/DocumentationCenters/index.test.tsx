import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import AdminDocumentationCentersPage from './index'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))

const RAW_USERS_RESPONSE = {
  total_users: 2,
  users_with_credit: 1,
  users: [
    {
      id: 1,
      name: 'OrtoDoc Imagem',
      email: 'contato@ortodocimagem.com',
      firebase_id: 'firebase_center_1',
      admin: false,
      user_type: 'documentation_center',
    },
    {
      id: 2,
      name: 'Dr. Exemplo',
      email: 'exemplo@clinicabr.com',
      firebase_id: 'firebase_dentist_1',
      admin: false,
      user_type: 'dentist',
    },
  ],
}

const server = setupServer(http.get('*/users', () => HttpResponse.json(RAW_USERS_RESPONSE)))

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AdminDocumentationCentersPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('AdminDocumentationCentersPage', () => {
  it('lists only documentation_center users, not other user types', async () => {
    renderPage()

    expect(await screen.findByText('OrtoDoc Imagem')).toBeInTheDocument()
    expect(screen.getByText('contato@ortodocimagem.com')).toBeInTheDocument()
    expect(screen.queryByText('Dr. Exemplo')).not.toBeInTheDocument()
  })

  it('shows an error message when the request fails', async () => {
    server.use(http.get('*/users', () => new HttpResponse(null, { status: 500 })))
    renderPage()

    expect(
      await screen.findByText('Não foi possível carregar os centros de documentação.'),
    ).toBeInTheDocument()
  })

  it('shows the empty message when there are no documentation centers', async () => {
    server.use(
      http.get('*/users', () =>
        HttpResponse.json({ total_users: 0, users_with_credit: 0, users: [] }),
      ),
    )
    renderPage()

    expect(
      await screen.findByText('Nenhum centro de documentação encontrado.'),
    ).toBeInTheDocument()
  })
})
