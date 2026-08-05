import { describe, it, expect, beforeAll, afterEach, afterAll, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Routes, Route } from 'react-router'
import { setupServer } from 'msw/node'
import AdminQueuePage from './index'
import { serviceOrdersHandlers } from '@/mocks/handlers/serviceOrders'
import { serviceOrdersFixture, resetServiceOrdersFixture } from '@/mocks/data/serviceOrders'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))

const server = setupServer(...serviceOrdersHandlers)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  resetServiceOrdersFixture()
})
afterAll(() => server.close())

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route path="/admin" element={<AdminQueuePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('AdminQueuePage', () => {
  it('lists service orders across every branch and center, unfiltered', async () => {
    renderPage()

    for (const os of serviceOrdersFixture) {
      await waitFor(() => expect(screen.getByText(os.number)).toBeInTheDocument())
    }
  })

  it('shows the Center and Filial columns for each order', async () => {
    renderPage()

    const target = serviceOrdersFixture[0]
    await waitFor(() => expect(screen.getByText(target.number)).toBeInTheDocument())

    const row = screen.getByText(target.number).closest('tr')!
    expect(within(row).getByText(target.documentationCenterName)).toBeInTheDocument()
    expect(within(row).getByText(target.branchName)).toBeInTheDocument()
  })

  it('shows the real 3-state admin status label, not the Center-facing simplification', async () => {
    renderPage()

    const emAnalise = serviceOrdersFixture.find((os) => os.status === 'em_analise')!
    await waitFor(() => expect(screen.getByText(emAnalise.number)).toBeInTheDocument())

    const row = screen.getByText(emAnalise.number).closest('tr')!
    expect(within(row).getByText('Em análise')).toBeInTheDocument()
    expect(within(row).queryByText('Enviado')).not.toBeInTheDocument()
  })

  it('links "Ver" to the Admin OS detail route', async () => {
    renderPage()

    const target = serviceOrdersFixture[0]
    await waitFor(() => expect(screen.getByText(target.number)).toBeInTheDocument())

    const row = screen.getByText(target.number).closest('tr')!
    expect(within(row).getByRole('link', { name: 'Ver' })).toHaveAttribute(
      'href',
      `/admin/relatorios/${target.id}`,
    )
  })
})
