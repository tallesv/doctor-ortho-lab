import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Routes, Route } from 'react-router'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage'
import NewServiceOrderPage from './index'
import { useAuth } from '@/hooks/auth'
import { serviceOrdersHandlers } from '@/mocks/handlers/serviceOrders'
import { serviceOrdersFixture, resetServiceOrdersFixture } from '@/mocks/data/serviceOrders'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null }, storage: {} }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/hooks/auth')
vi.mock('firebase/storage', () => ({
  ref: vi.fn(),
  uploadBytes: vi.fn(),
  getDownloadURL: vi.fn(),
}))

const mockedUseAuth = vi.mocked(useAuth)
const mockedRef = vi.mocked(ref)
const mockedUploadBytes = vi.mocked(uploadBytes)
const mockedGetDownloadURL = vi.mocked(getDownloadURL)

const LOCAL_BRANCH = {
  id: 'branch-1',
  documentation_center_id: 'center-1',
  name: 'Unidade Matriz',
}

const server = setupServer(
  http.get('*/users/:firebaseId/branches', () => HttpResponse.json([LOCAL_BRANCH])),
  ...serviceOrdersHandlers,
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
beforeEach(() => {
  mockedRef.mockReset()
  mockedUploadBytes.mockReset()
  mockedGetDownloadURL.mockReset()
  mockedRef.mockImplementation((_storage, path) => ({ fullPath: path }) as never)
  mockedUploadBytes.mockResolvedValue({} as never)
  // Carries the real path through to the resolved URL (instead of one
  // constant for every file) so tests can assert each file landed under
  // the correct field with the correct storage-path convention, not just
  // that *a* URL came back.
  mockedGetDownloadURL.mockImplementation(async (fileRef) =>
    `https://storage.test/${(fileRef as { fullPath: string }).fullPath}`,
  )
})
afterEach(() => {
  server.resetHandlers()
  resetServiceOrdersFixture()
})
afterAll(() => server.close())

function renderPage(branchId: string) {
  mockedUseAuth.mockReturnValue({
    user: { uid: 'firebase_doccenter_1' } as never,
    role: 'documentation_center',
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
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
    renderPage(LOCAL_BRANCH.id)

    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('Informe o nome do ortodontista.')).toBeInTheDocument()
  })

  it('does not claim the branch has no credits while the branch list is still loading', async () => {
    let resolveBranches: () => void = () => {}
    // Signals once the handler is actually in flight and has captured the
    // real `resolveBranches` above — without it, calling `resolveBranches()`
    // right after `renderPage` races the async handler and can resolve a
    // stale no-op, leaving the query (and the test) hanging forever.
    const handlerReady = new Promise<void>((markReady) => {
      server.use(
        http.get('*/users/:firebaseId/branches', async () => {
          markReady()
          await new Promise<void>((resolve) => {
            resolveBranches = resolve
          })
          return HttpResponse.json([LOCAL_BRANCH])
        }),
      )
    })
    renderPage(LOCAL_BRANCH.id)

    expect(screen.queryByText('Sem créditos disponíveis nesta filial.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()

    await handlerReady
    resolveBranches()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enviar' })).toBeEnabled())
    expect(screen.queryByText('Sem créditos disponíveis nesta filial.')).not.toBeInTheDocument()
  })

  it('shows a distinct error message and disables submit when the branch fails to load', async () => {
    server.use(http.get('*/users/:firebaseId/branches', () => new HttpResponse(null, { status: 500 })))
    renderPage(LOCAL_BRANCH.id)

    expect(
      await screen.findByText('Não foi possível carregar os dados da filial.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Sem créditos disponíveis nesta filial.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()
  })

  it('creates the service order and returns to the list', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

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
    expect(created?.branchName).toBe(LOCAL_BRANCH.name)
    expect(created?.documentationCenterName).toBe('OrtoDoc Imagem')
    // Each field must be asserted against ITS OWN expected filename and the
    // shared branchId, so a field-swap or a missing branchId segment in the
    // storage path would make this test fail.
    expect(created?.files.upperArchScan).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/[0-9a-f-]{36}-superior\.stl$/,
    )
    expect(created?.files.lowerArchScan).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/[0-9a-f-]{36}-inferior\.stl$/,
    )
    expect(created?.files.cephalometric).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/[0-9a-f-]{36}-perfil\.jpg$/,
    )
  })

  it('shows an error message and does not create the service order when a file upload fails', async () => {
    const user = userEvent.setup()
    mockedUploadBytes.mockRejectedValueOnce(new Error('network error'))
    renderPage(LOCAL_BRANCH.id)

    await user.type(screen.getByLabelText('Nome do Ortodontista'), 'Dra. Ana Souza')
    await user.type(screen.getByLabelText('Email do Ortodontista'), 'ana.souza@clinica.com.br')
    await user.type(screen.getByLabelText('Ordem de Serviço / Número / Registro'), 'OS-08888')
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

    expect(
      await screen.findByText('Não foi possível enviar os arquivos. Tente novamente.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('lista de ordens')).not.toBeInTheDocument()
    expect(serviceOrdersFixture.find((os) => os.number === 'OS-08888')).toBeUndefined()
  })
})
