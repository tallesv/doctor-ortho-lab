import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, afterAll } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Routes, Route } from 'react-router'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import RealServiceOrderDetailPage from './index'
import { useAuth } from '@/hooks/auth'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

const RAW_SERVICE_ORDER = {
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
  upper_arch: 'https://firebasestorage.googleapis.com/arco-superior.jpg',
  lower_arch: 'https://firebasestorage.googleapis.com/arco-inferior.jpg',
  profile_teleradiography: 'https://firebasestorage.googleapis.com/telerradiografia.jpg',
  report_url: null,
  report_summary_url: null,
  image1: null,
  image2: null,
  image3: null,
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
}

const server = setupServer(
  http.get('*/service_orders/:id', ({ params }) => {
    if (params.id !== '3') return new HttpResponse(null, { status: 404 })
    return HttpResponse.json(RAW_SERVICE_ORDER)
  }),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

beforeEach(() => {
  mockedUseAuth.mockReturnValue({
    user: { uid: 'firebase_doccenter_1' } as never,
    role: 'documentation_center',
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
})

function renderDetail(id: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/os/${id}`]}>
        <Routes>
          <Route path="/os/:id" element={<RealServiceOrderDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('RealServiceOrderDetailPage', () => {
  it('renders the request data from the real API shape', async () => {
    renderDetail('3')

    expect(
      await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Dr. Exemplo · exemplo@clinicabr.com · OS OS-2026-001', { exact: false }),
    ).toBeInTheDocument()
    expect(screen.getByText('Mista')).toBeInTheDocument()
    expect(screen.getByText('Orto-cirúrgico')).toBeInTheDocument()
    expect(screen.getByText('08/08/2026')).toBeInTheDocument()
    expect(screen.getByText('Enviado')).toBeInTheDocument()
  })

  it('renders the real patient name and age', async () => {
    renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    expect(screen.getByText('Maria Silva')).toBeInTheDocument()
    expect(screen.getByText('14')).toBeInTheDocument()
  })

  it('shows a dash for age when it is null', async () => {
    server.use(
      http.get('*/service_orders/:id', () =>
        HttpResponse.json({ ...RAW_SERVICE_ORDER, age: null }),
      ),
    )
    renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    expect(screen.getByText('—')).toBeInTheDocument()
  })

  it('shows Respondido status for an answered order', async () => {
    server.use(
      http.get('*/service_orders/:id', () =>
        HttpResponse.json({ ...RAW_SERVICE_ORDER, status: 'answered' }),
      ),
    )
    renderDetail('3')

    expect(await screen.findByText('Respondido')).toBeInTheDocument()
  })

  it('links the three exam files with distinct labels', async () => {
    renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    expect(screen.getByRole('link', { name: '📎 Arco superior' })).toHaveAttribute(
      'href',
      RAW_SERVICE_ORDER.upper_arch,
    )
    expect(screen.getByRole('link', { name: '📎 Arco inferior' })).toHaveAttribute(
      'href',
      RAW_SERVICE_ORDER.lower_arch,
    )
    expect(screen.getByRole('link', { name: '📎 Telerradiografia' })).toHaveAttribute(
      'href',
      RAW_SERVICE_ORDER.profile_teleradiography,
    )
  })

  it('omits a file link when that field is null', async () => {
    server.use(
      http.get('*/service_orders/:id', () =>
        HttpResponse.json({ ...RAW_SERVICE_ORDER, profile_teleradiography: null }),
      ),
    )
    renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    expect(screen.queryByRole('link', { name: '📎 Telerradiografia' })).not.toBeInTheDocument()
  })

  it('shows an error message when the request fails', async () => {
    server.use(http.get('*/service_orders/:id', () => new HttpResponse(null, { status: 500 })))
    renderDetail('3')

    expect(
      await screen.findByText('Não foi possível carregar a ordem de serviço.'),
    ).toBeInTheDocument()
  })

  it('shows the data for a dentist-mapped admin viewing an order that is not their own', async () => {
    mockedUseAuth.mockReturnValue({
      user: { uid: 'firebase_some_other_orthodontist' } as never,
      role: 'admin',
      loading: false,
      signIn: vi.fn(),
      signOut: vi.fn(),
    })
    renderDetail('3')

    expect(
      await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' }),
    ).toBeInTheDocument()
  })

  it('shows the editable report section, but a read-only images section, for admin', async () => {
    mockedUseAuth.mockReturnValue({
      user: { uid: 'firebase_admin_1' } as never,
      role: 'admin',
      loading: false,
      signIn: vi.fn(),
      signOut: vi.fn(),
    })
    renderDetail('3')

    expect(
      await screen.findByRole('heading', { name: 'Relatório de Programação' }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Relatório do Sumário')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Imagens' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Imagem Panorâmica')).not.toBeInTheDocument()
    expect(screen.getAllByText('Aguardando envio')).toHaveLength(3)
  })

  it('shows the read-only images section, and the read-only report section, for a documentation_center viewer', async () => {
    renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    expect(
      screen.getByRole('heading', { name: 'Relatório de Programação' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Imagens' })).toBeInTheDocument()
    expect(screen.getAllByText('Aguardando envio')).toHaveLength(5)
    expect(screen.queryByLabelText('Relatório do Sumário')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Imagem Panorâmica')).not.toBeInTheDocument()
  })

  it('renders the Imagens section above Relatório de Programação', async () => {
    renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    const headings = screen.getAllByRole('heading').map((heading) => heading.textContent)
    expect(headings.indexOf('Imagens')).toBeLessThan(headings.indexOf('Relatório de Programação'))
  })
})
