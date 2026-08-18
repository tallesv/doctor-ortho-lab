import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Routes, Route } from 'react-router'
import { setupServer } from 'msw/node'
import ServiceOrderDetailPage from './index'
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

function mockRole(role: 'documentation_center' | 'orthodontist' | 'admin') {
  mockedUseAuth.mockReturnValue({
    user: { uid: '1' } as never,
    role,
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
}

function renderDetail(id: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/os/${id}`]}>
        <Routes>
          <Route path="/os/:id" element={<ServiceOrderDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('ServiceOrderDetailPage', () => {
  it('renders the read-only request data for any role', async () => {
    mockRole('documentation_center')
    const target = serviceOrdersFixture[0]
    renderDetail(target.id)

    await waitFor(() =>
      expect(screen.getByText(target.orthodontistName, { exact: false })).toBeInTheDocument(),
    )
    expect(screen.getByRole('link', { name: '📎 Arco superior' })).toHaveAttribute(
      'href',
      target.files.upperArchScan,
    )
    expect(screen.getByRole('link', { name: '📎 Arco inferior' })).toHaveAttribute(
      'href',
      target.files.lowerArchScan,
    )
    expect(screen.getByRole('link', { name: '📎 Telerradiografia' })).toHaveAttribute(
      'href',
      target.files.cephalometric,
    )
  })

  it('titles the page with the branch name carried on the service order itself', async () => {
    mockRole('orthodontist')
    const target = serviceOrdersFixture[0]
    renderDetail(target.id)

    expect(
      await screen.findByRole('heading', {
        name: `Assistente Automático - ${target.branchName}`,
      }),
    ).toBeInTheDocument()
  })

  it('shows Admin the real 3-state status, not the Center-facing simplification', async () => {
    mockRole('admin')
    const target = serviceOrdersFixture.find((os) => os.status === 'em_analise')!
    renderDetail(target.id)

    expect(await screen.findByText('Em análise')).toBeInTheDocument()
    expect(screen.queryByText('Enviado')).not.toBeInTheDocument()
  })

  it('shows Centro the simplified status for the same order Admin sees as "Em análise"', async () => {
    mockRole('documentation_center')
    const target = serviceOrdersFixture.find((os) => os.status === 'em_analise')!
    renderDetail(target.id)

    expect(await screen.findByText('Enviado')).toBeInTheDocument()
    expect(screen.queryByText('Em análise')).not.toBeInTheDocument()
  })

  it('shows the Admin report upload controls only for the admin role', async () => {
    mockRole('admin')
    const target = serviceOrdersFixture.find((os) => os.status !== 'concluida')!
    renderDetail(target.id)

    expect(await screen.findByRole('button', { name: 'Enviar Relatórios' })).toBeInTheDocument()
  })

  it('shows no upload control and an "aguardando análise" message for Centro/Orto before reports exist', async () => {
    mockRole('documentation_center')
    const target = serviceOrdersFixture.find((os) => os.status !== 'concluida')!
    const { container } = renderDetail(target.id)

    await waitFor(() =>
      expect(screen.getByText(target.orthodontistName, { exact: false })).toBeInTheDocument(),
    )
    expect(screen.queryByRole('button', { name: 'Enviar Relatórios' })).not.toBeInTheDocument()
    expect(screen.getByText('Aguardando análise.')).toBeInTheDocument()
    expect(container.querySelectorAll('input[type="file"]')).toHaveLength(0)
  })

  it('shows no upload control and an "aguardando análise" message for the orthodontist role before reports exist', async () => {
    mockRole('orthodontist')
    const target = serviceOrdersFixture.find((os) => os.status !== 'concluida')!
    const { container } = renderDetail(target.id)

    await waitFor(() =>
      expect(screen.getByText(target.orthodontistName, { exact: false })).toBeInTheDocument(),
    )
    expect(screen.queryByRole('button', { name: 'Enviar Relatórios' })).not.toBeInTheDocument()
    expect(screen.getByText('Aguardando análise.')).toBeInTheDocument()
    expect(container.querySelectorAll('input[type="file"]')).toHaveLength(0)
  })

  it('shows report links once reports are available', async () => {
    mockRole('orthodontist')
    const target = serviceOrdersFixture.find((os) => os.status === 'concluida')!
    renderDetail(target.id)

    expect(
      await screen.findByRole('link', { name: 'Relatório de sumário diagnóstico' }),
    ).toHaveAttribute('href', target.diagnosticReportUrl)
  })

  it('clears the "not visualized" flag when a Centro user opens a changed OS', async () => {
    mockRole('documentation_center')
    const target = serviceOrdersFixture.find((os) => os.adminChanged)!
    renderDetail(target.id)

    await waitFor(() => {
      const updated = serviceOrdersFixture.find((os) => os.id === target.id)
      expect(updated?.adminChanged).toBe(false)
    })
  })

  it('does not clear the flag when an admin opens a changed OS', async () => {
    mockRole('admin')
    const target = serviceOrdersFixture.find((os) => os.adminChanged)!
    renderDetail(target.id)

    await screen.findByRole('button', { name: 'Enviar Relatórios' })

    const updated = serviceOrdersFixture.find((os) => os.id === target.id)
    expect(updated?.adminChanged).toBe(true)
  })

  it('does not clear the flag when an orthodontist opens a changed OS — the badge tracks only whether the Center has seen it', async () => {
    mockRole('orthodontist')
    const target = serviceOrdersFixture.find((os) => os.adminChanged)!
    renderDetail(target.id)

    await waitFor(() =>
      expect(screen.getByText(target.orthodontistName, { exact: false })).toBeInTheDocument(),
    )

    const updated = serviceOrdersFixture.find((os) => os.id === target.id)
    expect(updated?.adminChanged).toBe(true)
  })

  it('lets Admin attach both reports and mark the OS concluded', async () => {
    const user = userEvent.setup()
    mockRole('admin')
    const target = serviceOrdersFixture.find((os) => os.status !== 'concluida')!
    renderDetail(target.id)

    const diagnosticInput = await screen.findByLabelText(
      'Envio relatório segunda opinião de sumário diagnóstico',
    )
    const treatmentInput = screen.getByLabelText(
      'Envio relatório segunda opinião de plano de tratamento',
    )

    expect(screen.getByRole('button', { name: 'Enviar Relatórios' })).toBeDisabled()

    await user.upload(diagnosticInput, new File(['x'], 'diagnostico.pdf'))
    expect(screen.getByRole('button', { name: 'Enviar Relatórios' })).toBeDisabled()

    await user.upload(treatmentInput, new File(['x'], 'plano.pdf'))
    expect(screen.getByRole('button', { name: 'Enviar Relatórios' })).toBeEnabled()

    await user.click(screen.getByRole('button', { name: 'Enviar Relatórios' }))

    await waitFor(() => {
      const updated = serviceOrdersFixture.find((os) => os.id === target.id)
      expect(updated?.status).toBe('concluida')
      expect(updated?.diagnosticReportUrl).toBe('diagnostico.pdf')
    })
  })
})
