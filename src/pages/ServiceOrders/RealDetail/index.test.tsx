import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, afterAll } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import RealServiceOrderDetailPage from './index'
import CentroServiceOrdersPage from '@/pages/Centro/ServiceOrders'
import { useAuth } from '@/hooks/auth'
import i18n from '@/config/i18n'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

const RAW_SERVICE_ORDER = {
  id: 3,
  branch_id: 7,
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
  branch: { id: 7, documentation_center_id: 4, name: 'Filial Paulista' },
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

function LocationProbe() {
  const location = useLocation()
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>
}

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

/** Mounts the real Centro/Admin routes so "Voltar" can be followed end-to-end. */
function renderApp(initialPath: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <LocationProbe />
        <Routes>
          <Route path="/centro/ordens-de-servico" element={<CentroServiceOrdersPage />} />
          <Route path="/centro/ordens-de-servico/:id" element={<RealServiceOrderDetailPage />} />
          <Route path="/admin" element={<h1>Fila de Solicitações</h1>} />
          <Route path="/admin/relatorios/:id" element={<RealServiceOrderDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function mockAdmin() {
  mockedUseAuth.mockReturnValue({
    user: { uid: 'firebase_admin_1' } as never,
    role: 'admin',
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
}

const CENTRO_LIST_HANDLERS = [
  http.get('*/users/:firebaseId/branches', () =>
    HttpResponse.json([
      { id: 2, documentation_center_id: 4, name: 'Filial Centro' },
      { id: 7, documentation_center_id: 4, name: 'Filial Paulista' },
    ]),
  ),
  http.get('*/branches/:branchId/service_orders', ({ params }) =>
    HttpResponse.json(params.branchId === '7' ? [RAW_SERVICE_ORDER] : []),
  ),
  http.get('*/users/:firebaseId', () => HttpResponse.json({ credit_amount: 10 })),
]

function sectionHeadings() {
  return screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
}

describe('RealServiceOrderDetailPage', () => {
  it('renders in English when the language is en', async () => {
    await i18n.changeLanguage('en')
    try {
      renderDetail('3')

      expect(
        await screen.findByRole('heading', { name: 'Automatic assistant - Filial Paulista' }),
      ).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Planning report' })).toBeInTheDocument()
      expect(screen.getAllByText('Awaiting upload').length).toBeGreaterThanOrEqual(2)
    } finally {
      await i18n.changeLanguage('pt-BR')
    }
  })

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
    expect(screen.getByRole('link', { name: 'Arco superior' })).toHaveAttribute(
      'href',
      RAW_SERVICE_ORDER.upper_arch,
    )
    expect(screen.getByRole('link', { name: 'Arco inferior' })).toHaveAttribute(
      'href',
      RAW_SERVICE_ORDER.lower_arch,
    )
    expect(screen.getByRole('link', { name: 'Telerradiografia' })).toHaveAttribute(
      'href',
      RAW_SERVICE_ORDER.profile_teleradiography,
    )
  })

  it('renders the exam files as subtle new-tab links, and no 📎 anywhere on the page', async () => {
    const { container } = renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    for (const name of ['Arco superior', 'Arco inferior', 'Telerradiografia']) {
      const link = screen.getByRole('link', { name })
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noreferrer')
      expect(link).toHaveAttribute('data-variant', 'subtle')
      expect(link).not.toHaveClass('border')
      expect(link).toHaveClass('hover:underline')
    }
    expect(container.textContent).not.toContain('📎')
  })

  it('does not render an exam file link when its URL is an empty string', async () => {
    server.use(
      http.get('*/service_orders/:id', () =>
        HttpResponse.json({ ...RAW_SERVICE_ORDER, upper_arch: '', lower_arch: null }),
      ),
    )
    renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    expect(screen.queryByRole('link', { name: 'Arco superior' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Arco inferior' })).not.toBeInTheDocument()
    expect(screen.queryByText('Arco superior')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Telerradiografia' })).toBeInTheDocument()
  })

  it('omits a file link when that field is null', async () => {
    server.use(
      http.get('*/service_orders/:id', () =>
        HttpResponse.json({ ...RAW_SERVICE_ORDER, profile_teleradiography: null }),
      ),
    )
    renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    expect(screen.queryByRole('link', { name: 'Telerradiografia' })).not.toBeInTheDocument()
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

  it('renders Relatório de Programação, then Dados da requisição, then Imagens, for Centro', async () => {
    renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    expect(sectionHeadings()).toEqual(['Relatório de Programação', 'Dados da requisição', 'Imagens'])
  })

  it('renders the same section order for Admin, with the editable report section first', async () => {
    mockAdmin()
    server.use(
      http.get('*/service_orders/:id', () =>
        HttpResponse.json({ ...RAW_SERVICE_ORDER, report_summary_url: 'https://storage.test/s.pdf' }),
      ),
    )
    renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    expect(sectionHeadings()).toEqual(['Relatório de Programação', 'Dados da requisição', 'Imagens'])
    expect(screen.getByRole('button', { name: 'Substituir Relatório do Sumário' })).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Enviar Alternativa do Plano de Tratamento' }),
    ).toBeInTheDocument()
  })

  it('keeps the title and subtitle above every section, below the Voltar link', async () => {
    const { container } = renderDetail('3')

    const title = await screen.findByRole('heading', {
      level: 1,
      name: 'Assistente Automático - Filial Paulista',
    })
    const voltar = screen.getByRole('link', { name: 'Voltar' })
    const firstSection = screen.getByRole('heading', { name: 'Relatório de Programação' })
    expect(voltar.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(title.compareDocumentPosition(firstSection) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getAllByRole('link', { name: 'Voltar' })).toHaveLength(1)
    expect(container.querySelector('h1')).toBe(title)
  })

  it('shows only the loading text while the order is loading', () => {
    server.use(http.get('*/service_orders/:id', () => new Promise<never>(() => {})))
    renderDetail('3')

    expect(screen.getByText('Carregando...')).toBeInTheDocument()
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
  })

  describe('Voltar', () => {
    it('points Centro to the list with the order\'s own branch selected', async () => {
      renderDetail('3')

      expect(await screen.findByRole('link', { name: 'Voltar' })).toHaveAttribute(
        'href',
        '/centro/ordens-de-servico?branchId=7',
      )
    })

    it('points Admin to the Fila de Solicitações', async () => {
      mockAdmin()
      renderDetail('3')

      expect(await screen.findByRole('link', { name: 'Voltar' })).toHaveAttribute('href', '/admin')
    })

    it('is still shown on a load error: Centro goes to the list without a branch', async () => {
      server.use(http.get('*/service_orders/:id', () => new HttpResponse(null, { status: 500 })))
      renderDetail('3')

      await screen.findByText('Não foi possível carregar a ordem de serviço.')
      expect(screen.getByRole('link', { name: 'Voltar' })).toHaveAttribute(
        'href',
        '/centro/ordens-de-servico',
      )
    })

    it('is still shown on a load error: Admin goes to /admin', async () => {
      mockAdmin()
      server.use(http.get('*/service_orders/:id', () => new HttpResponse(null, { status: 500 })))
      renderDetail('3')

      await screen.findByText('Não foi possível carregar a ordem de serviço.')
      expect(screen.getByRole('link', { name: 'Voltar' })).toHaveAttribute('href', '/admin')
    })

    it('returns Centro from "Ver" back to the same branch, highlighted, with its table listed', async () => {
      const user = userEvent.setup()
      server.use(...CENTRO_LIST_HANDLERS)
      renderApp('/centro/ordens-de-servico?branchId=7')

      await user.click(await screen.findByRole('link', { name: 'Ver' }))
      await user.click(await screen.findByRole('link', { name: 'Voltar' }))

      expect(screen.getByTestId('location')).toHaveTextContent(
        /^\/centro\/ordens-de-servico\?branchId=7$/,
      )
      expect(await screen.findByRole('button', { name: 'Filial Paulista' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      expect(screen.getByRole('button', { name: 'Filial Centro' })).toHaveAttribute(
        'aria-pressed',
        'false',
      )
      expect(await screen.findByText('OS-2026-001')).toBeInTheDocument()
    })

    it('selects the order\'s own branch when the detail page was opened directly', async () => {
      const user = userEvent.setup()
      server.use(...CENTRO_LIST_HANDLERS)
      renderApp('/centro/ordens-de-servico/3')

      await user.click(await screen.findByRole('link', { name: 'Voltar' }))

      expect(screen.getByTestId('location')).toHaveTextContent(
        /^\/centro\/ordens-de-servico\?branchId=7$/,
      )
      expect(await screen.findByRole('button', { name: 'Filial Paulista' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
    })

    it('takes Admin back to /admin, and is reachable by keyboard', async () => {
      const user = userEvent.setup()
      mockAdmin()
      renderApp('/admin/relatorios/3')

      const voltar = await screen.findByRole('link', { name: 'Voltar' })
      await user.tab()
      expect(voltar).toHaveFocus()
      await user.keyboard('{Enter}')

      expect(screen.getByTestId('location')).toHaveTextContent(/^\/admin$/)
      expect(screen.getByRole('heading', { name: 'Fila de Solicitações' })).toBeInTheDocument()
    })
  })
})
