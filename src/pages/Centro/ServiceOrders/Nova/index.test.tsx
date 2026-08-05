import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Routes, Route } from 'react-router'
import { setupServer } from 'msw/node'
import { http, HttpResponse, delay } from 'msw'
import NewServiceOrderPage from './index'
import { branchesHandlers } from '@/mocks/handlers/branches'
import { serviceOrdersHandlers } from '@/mocks/handlers/serviceOrders'
import { branchesFixture, resetBranchesFixture } from '@/mocks/data/branches'
import { serviceOrdersFixture, resetServiceOrdersFixture } from '@/mocks/data/serviceOrders'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const server = setupServer(...branchesHandlers, ...serviceOrdersHandlers)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  resetBranchesFixture()
  resetServiceOrdersFixture()
})
afterAll(() => server.close())

function renderPage(branchId: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/centro/ordens-de-servico/nova?branchId=${branchId}`]}>
        <Routes>
          <Route path="/centro/ordens-de-servico/nova" element={<NewServiceOrderPage />} />
          <Route path="/centro/ordens-de-servico" element={<div>lista de ordens</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function makeFile(name: string) {
  return new File(['conteudo'], name, { type: 'application/octet-stream' })
}

describe('NewServiceOrderPage', () => {
  it('shows a validation error when required fields are missing on submit', async () => {
    const user = userEvent.setup()
    renderPage(branchesFixture[0].id)

    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('Informe o nome do ortodontista.')).toBeInTheDocument()
  })

  it('disables submit and shows a message when the branch has no credits', async () => {
    branchesFixture[0].creditBalance = 0
    renderPage(branchesFixture[0].id)

    await waitFor(() =>
      expect(screen.getByText('Sem créditos disponíveis nesta filial.')).toBeInTheDocument(),
    )
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()
  })

  it('does not claim the branch has no credits while the branch list is still loading', async () => {
    server.use(
      http.get('*/branches', async () => {
        await delay(50)
        return HttpResponse.json(branchesFixture)
      }),
    )
    renderPage(branchesFixture[0].id)

    expect(screen.queryByText('Sem créditos disponíveis nesta filial.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()

    await waitFor(() => expect(screen.getByRole('button', { name: 'Enviar' })).toBeEnabled())
    expect(screen.queryByText('Sem créditos disponíveis nesta filial.')).not.toBeInTheDocument()
  })

  it('creates the service order, deducts a credit, and returns to the list', async () => {
    const user = userEvent.setup()
    const startingCredits = branchesFixture[0].creditBalance
    renderPage(branchesFixture[0].id)

    await user.type(screen.getByLabelText('Nome do Ortodontista'), 'Dra. Ana Souza')
    await user.type(screen.getByLabelText('Email do Ortodontista'), 'ana.souza@clinica.com.br')
    await user.type(screen.getByLabelText('Ordem de Serviço / Número / Registro'), 'OS-09999')
    await user.click(screen.getByRole('radio', { name: 'Orto-cirúrgico' }))
    await user.upload(
      screen.getByLabelText('Envio do escaneamento do arco superior'),
      makeFile('superior.stl'),
    )
    await user.upload(
      screen.getByLabelText('Envio do escaneamento do arco inferior'),
      makeFile('inferior.stl'),
    )
    await user.upload(
      screen.getByLabelText('Envio telerradiografia de perfil'),
      makeFile('perfil.jpg'),
    )

    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('lista de ordens')).toBeInTheDocument()

    const created = serviceOrdersFixture.find((os) => os.number === 'OS-09999')
    expect(created).toBeDefined()
    expect(created?.orthodontistName).toBe('Dra. Ana Souza')
    expect(created?.planningOpinion).toBe('orto_cirurgico')
    expect(created?.branchName).toBe(branchesFixture[0].name)
    expect(created?.documentationCenterName).toBe('OrtoDoc Imagem')
    expect(created?.files.upperArchScan).toBe('superior.stl')

    const branch = branchesFixture.find((b) => b.id === branchesFixture[0].id)
    expect(branch?.creditBalance).toBe(startingCredits - 1)
  })
})
