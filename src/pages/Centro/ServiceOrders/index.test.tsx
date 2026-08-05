import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { setupServer } from 'msw/node'
import CentroServiceOrdersPage from './index'
import { branchesHandlers } from '@/mocks/handlers/branches'
import { serviceOrdersHandlers } from '@/mocks/handlers/serviceOrders'
import { branchesFixture, resetBranchesFixture } from '@/mocks/data/branches'
import { serviceOrdersFixture, resetServiceOrdersFixture } from '@/mocks/data/serviceOrders'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))

const server = setupServer(...branchesHandlers, ...serviceOrdersHandlers)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  resetBranchesFixture()
  resetServiceOrdersFixture()
})
afterAll(() => server.close())

function renderPage(initialPath = '/centro/ordens-de-servico') {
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
  it('defaults to the first branch and lists only its service orders', async () => {
    renderPage()

    const firstBranchOrder = serviceOrdersFixture.find(
      (os) => os.branchId === branchesFixture[0].id,
    )!
    await waitFor(() => expect(screen.getByText(firstBranchOrder.number)).toBeInTheDocument())

    const otherBranchOrder = serviceOrdersFixture.find(
      (os) => os.branchId !== branchesFixture[0].id,
    )
    if (otherBranchOrder) {
      expect(screen.queryByText(otherBranchOrder.number)).not.toBeInTheDocument()
    }
  })

  it('shows the credits available for the selected branch', async () => {
    renderPage()

    await waitFor(() =>
      expect(screen.getByText(String(branchesFixture[0].creditBalance))).toBeInTheDocument(),
    )
  })

  it('shows a "Não visualizado" badge for orders admin has changed', async () => {
    renderPage()

    const changed = serviceOrdersFixture.find(
      (os) => os.branchId === branchesFixture[0].id && os.adminChanged,
    )
    if (!changed) throw new Error('fixture must seed an adminChanged OS on the first branch')

    await waitFor(() => expect(screen.getByText(changed.number)).toBeInTheDocument())
    expect(screen.getAllByText('Não visualizado').length).toBeGreaterThan(0)
  })

  it('switches branches via the selector and reloads the list', async () => {
    const user = userEvent.setup()
    renderPage()

    const firstBranchOrder = serviceOrdersFixture.find(
      (os) => os.branchId === branchesFixture[0].id,
    )!
    await waitFor(() => expect(screen.getByText(firstBranchOrder.number)).toBeInTheDocument())

    await user.selectOptions(screen.getByLabelText('Filial:'), branchesFixture[1].id)

    const secondBranchOrder = serviceOrdersFixture.find(
      (os) => os.branchId === branchesFixture[1].id,
    )
    if (secondBranchOrder) {
      await waitFor(() => expect(screen.getByText(secondBranchOrder.number)).toBeInTheDocument())
    }
    expect(screen.queryByText(firstBranchOrder.number)).not.toBeInTheDocument()
  })

  it('links "Ver" to the correct OS detail path', async () => {
    renderPage()

    const target = serviceOrdersFixture.find((os) => os.branchId === branchesFixture[0].id)!
    await waitFor(() => expect(screen.getByText(target.number)).toBeInTheDocument())

    const row = screen.getByText(target.number).closest('tr')!
    expect(within(row).getByRole('link', { name: 'Ver' })).toHaveAttribute(
      'href',
      `/centro/ordens-de-servico/${target.id}`,
    )
  })
})
