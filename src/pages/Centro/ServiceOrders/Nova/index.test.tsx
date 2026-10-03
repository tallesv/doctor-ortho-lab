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

const RAW_USERS = [
  {
    id: 1,
    name: 'Dra. Ana Souza',
    email: 'ana.souza@clinica.com.br',
    firebase_id: 'firebase_ortho_1',
    admin: false,
    user_type: 'dentist',
  },
  {
    id: 2,
    name: 'Centro Exemplo',
    email: 'centro@exemplo.com.br',
    firebase_id: 'firebase_centro_1',
    admin: false,
    user_type: 'documentation_center',
  },
  {
    id: 3,
    name: 'Dr. Bruno Lima',
    email: 'bruno.lima@clinica.com.br',
    firebase_id: 'firebase_ortho_2',
    admin: false,
    user_type: 'dentist',
  },
]

const RAW_PATIENTS = [
  {
    id: 501,
    name: 'Paciente Existente',
    gender: 'Feminino',
    age: 10,
    user_id: 1,
    created_at: '2026-08-01T00:00:00.000Z',
    updated_at: '2026-08-01T00:00:00.000Z',
  },
]

function rawServiceOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: 99,
    branch_id: LOCAL_BRANCH.id,
    orthodontist_id: 1,
    order_number: 'OS-09999',
    status: 'sent',
    request_date: '2026-08-18',
    response_date: null,
    patient_name: 'Maria Silva',
    age: 14,
    dentition: 'permanent',
    opinion: 'orthodontic',
    upper_arch: null,
    lower_arch: null,
    profile_teleradiography: null,
    created_at: '2026-08-18T10:00:00.000Z',
    updated_at: '2026-08-18T10:00:00.000Z',
    branch: { id: LOCAL_BRANCH.id, documentation_center_id: 'center-1', name: LOCAL_BRANCH.name },
    orthodontist: {
      id: 1,
      name: 'Dra. Ana Souza',
      email: 'ana.souza@clinica.com.br',
      phone_number: '',
      specialty: '',
      firebase_id: 'firebase_ortho_1',
    },
    ...overrides,
  }
}

const server = setupServer(
  http.get('*/users/:firebaseId/branches', () => HttpResponse.json([LOCAL_BRANCH])),
  // GET /users is wrapped in a summary envelope, not a bare array.
  http.get('*/users', () =>
    HttpResponse.json({
      total_users: RAW_USERS.length,
      users_with_credit: RAW_USERS.length,
      users: RAW_USERS,
    }),
  ),
  http.get('*/users/:firebaseId/patients', () => HttpResponse.json(RAW_PATIENTS)),
  http.post('*/users/:firebaseId/patients', () =>
    HttpResponse.json({
      id: 777,
      name: 'Maria Silva',
      gender: 'Feminino',
      age: 14,
      user_id: 1,
      created_at: '2026-08-18T10:00:00.000Z',
      updated_at: '2026-08-18T10:00:00.000Z',
    }),
  ),
  http.get('*/users/:firebaseId', () =>
    HttpResponse.json({
      id: 2,
      name: 'Centro Exemplo',
      email: 'centro@exemplo.com.br',
      firebase_id: 'firebase_doccenter_1',
      admin: false,
      user_type: 'documentation_center',
      credit_amount: 10,
    }),
  ),
  http.patch('*/users/:firebaseId', () => HttpResponse.json({})),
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

// The image fields restrict `accept` to `image/*`; userEvent.upload only
// accepts a file whose type matches an input's `accept`, so these need a
// real image MIME type, unlike the untyped exam-file inputs above.
function makeImageFile(name: string) {
  return new File(['conteudo'], name, { type: 'image/jpeg' })
}

async function selectOrthodontist(user: ReturnType<typeof userEvent.setup>) {
  await waitFor(() => expect(screen.getByLabelText('Ortodontista')).not.toBeDisabled())
  await user.click(screen.getByLabelText('Ortodontista'))
  await screen.findByText('Dra. Ana Souza (ana.souza@clinica.com.br)')
  await user.click(screen.getByText('Dra. Ana Souza (ana.souza@clinica.com.br)'))
}

async function fillRequiredFields(user: ReturnType<typeof userEvent.setup>, orderNumber: string) {
  await selectOrthodontist(user)
  await user.click(screen.getByRole('button', { name: '+ Cadastrar novo paciente' }))
  await user.type(screen.getByLabelText('Nome do Paciente'), 'Maria Silva')
  await user.type(screen.getByLabelText('Idade do Paciente'), '14')
  await user.click(screen.getByRole('radio', { name: 'Feminino' }))
  await user.type(screen.getByLabelText('Ordem de Serviço / Número / Registro'), orderNumber)
  await user.upload(
    screen.getByLabelText('Envio do escaneamento do arco superior'),
    makeFile('superior.stl'),
  )
  await user.upload(
    screen.getByLabelText('Envio do escaneamento do arco inferior'),
    makeFile('inferior.stl'),
  )
  await user.upload(screen.getByLabelText('Envio telerradiografia de perfil'), makeFile('perfil.jpg'))
  await user.upload(screen.getByLabelText('Imagem Panorâmica'), makeImageFile('panoramica.jpg'))
  await user.upload(screen.getByLabelText('Fotografias Faciais'), makeImageFile('faciais.jpg'))
}

describe('NewServiceOrderPage', () => {
  it('renders the three image fields restricted to image files, only the last one optional', () => {
    renderPage(LOCAL_BRANCH.id)

    expect(screen.getByLabelText('Imagem Panorâmica')).toHaveAttribute('accept', 'image/*')
    expect(screen.getByLabelText('Fotografias Faciais')).toHaveAttribute('accept', 'image/*')
    expect(screen.getByLabelText('Fotografias Intraorais (opcional)')).toHaveAttribute(
      'accept',
      'image/*',
    )
  })

  it('requires the panoramic image and facial photographs before submitting', async () => {
    const user = userEvent.setup()
    let osCreateCalled = false
    server.use(
      http.post('*/branches/:branchId/service_orders', () => {
        osCreateCalled = true
        return HttpResponse.json(rawServiceOrder())
      }),
    )
    renderPage(LOCAL_BRANCH.id)

    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('Envie a imagem panorâmica.')).toBeInTheDocument()
    expect(screen.getByText('Envie as fotografias faciais.')).toBeInTheDocument()
    expect(osCreateCalled).toBe(false)
  })

  it('only lists orthodontists (user_type dentist) in the search-select, not every user', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await waitFor(() => expect(screen.getByLabelText('Ortodontista')).not.toBeDisabled())
    await user.click(screen.getByLabelText('Ortodontista'))

    expect(await screen.findByText('Dra. Ana Souza (ana.souza@clinica.com.br)')).toBeInTheDocument()
    expect(screen.getByText('Dr. Bruno Lima (bruno.lima@clinica.com.br)')).toBeInTheDocument()
    expect(screen.queryByText(/Centro Exemplo/)).not.toBeInTheDocument()
  })

  it('disables the Paciente search-select until an orthodontist is selected', () => {
    renderPage(LOCAL_BRANCH.id)

    expect(screen.getByLabelText('Paciente')).toBeDisabled()
  })

  it('enables the Paciente search-select once an orthodontist is selected, listing their patients', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await waitFor(() => expect(screen.getByLabelText('Paciente')).not.toBeDisabled())

    await user.click(screen.getByLabelText('Paciente'))
    expect(await screen.findByText('Paciente Existente (10 anos)')).toBeInTheDocument()
  })

  it('clears the selected patient when the orthodontist changes', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await waitFor(() => expect(screen.getByLabelText('Paciente')).not.toBeDisabled())
    await user.click(screen.getByLabelText('Paciente'))
    await user.click(await screen.findByText('Paciente Existente (10 anos)'))
    expect(screen.getByLabelText('Paciente')).toHaveValue('Paciente Existente (10 anos)')

    await user.click(screen.getByLabelText('Ortodontista'))
    await user.click(await screen.findByText('Dr. Bruno Lima (bruno.lima@clinica.com.br)'))

    expect(screen.getByLabelText('Paciente')).toHaveValue('')
  })

  it('clears the new-patient fields on a round trip back to new mode, not just when leaving it', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await user.click(screen.getByRole('button', { name: '+ Cadastrar novo paciente' }))
    await user.type(screen.getByLabelText('Nome do Paciente'), 'Maria Silva')
    await user.type(screen.getByLabelText('Idade do Paciente'), '14')
    await user.click(screen.getByRole('radio', { name: 'Feminino' }))

    await user.click(screen.getByRole('button', { name: 'Selecionar paciente existente' }))
    await user.click(screen.getByRole('button', { name: '+ Cadastrar novo paciente' }))

    expect(screen.getByLabelText('Nome do Paciente')).toHaveValue('')
    expect(screen.getByLabelText('Idade do Paciente')).toHaveValue(null)
    expect(screen.getByRole('radio', { name: 'Masculino' })).not.toBeChecked()
    expect(screen.getByRole('radio', { name: 'Feminino' })).not.toBeChecked()
  })

  it('shows an inline error but does not block submit when the patients list fails to load', async () => {
    const user = userEvent.setup()
    server.use(http.get('*/users/:firebaseId/patients', () => new HttpResponse(null, { status: 500 })))
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)

    expect(
      await screen.findByText('Não foi possível carregar a lista de pacientes.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeEnabled()
  })

  it('shows a validation error when no orthodontist is selected on submit', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await waitFor(() => expect(screen.getByLabelText('Ortodontista')).not.toBeDisabled())
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('Selecione um ortodontista.')).toBeInTheDocument()
  })

  it('shows a validation error when no patient is selected (existing mode, the default)', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('Selecione um paciente.')).toBeInTheDocument()
  })

  it('shows a validation error when the new patient name is missing', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await user.click(screen.getByRole('button', { name: '+ Cadastrar novo paciente' }))
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(
      await screen.findByText('Por favor insira o nome completo do paciente'),
    ).toBeInTheDocument()
  })

  it('shows a validation error when the new patient name has no surname', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await user.click(screen.getByRole('button', { name: '+ Cadastrar novo paciente' }))
    await user.type(screen.getByLabelText('Nome do Paciente'), 'Maria')
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('Por favor insira nome e sobrenome')).toBeInTheDocument()
  })

  it('accepts a new patient name with a first and last name', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await user.click(screen.getByRole('button', { name: '+ Cadastrar novo paciente' }))
    await user.type(screen.getByLabelText('Nome do Paciente'), 'Maria Silva')
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(screen.queryByText('Por favor insira nome e sobrenome')).not.toBeInTheDocument()
    expect(
      screen.queryByText('Por favor insira o nome completo do paciente'),
    ).not.toBeInTheDocument()
  })

  it('shows a validation error when the new patient age is out of the valid range', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await user.click(screen.getByRole('button', { name: '+ Cadastrar novo paciente' }))
    await user.type(screen.getByLabelText('Idade do Paciente'), '200')
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('A idade deve estar entre 0 e 129.')).toBeInTheDocument()
  })

  it('shows a validation error when the new patient age is missing', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await user.click(screen.getByRole('button', { name: '+ Cadastrar novo paciente' }))
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('Informe a idade do paciente.')).toBeInTheDocument()
  })

  it('shows a validation error when the new patient gender is missing', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await user.click(screen.getByRole('button', { name: '+ Cadastrar novo paciente' }))
    await user.type(screen.getByLabelText('Nome do Paciente'), 'Maria Silva')
    await user.type(screen.getByLabelText('Idade do Paciente'), '14')
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('Selecione o sexo do paciente.')).toBeInTheDocument()
  })

  it('does not claim the user has no credits while the credit balance is still loading', async () => {
    let resolveCredit: () => void = () => {}
    const handlerReady = new Promise<void>((markReady) => {
      server.use(
        http.get('*/users/:firebaseId', async () => {
          markReady()
          await new Promise<void>((resolve) => {
            resolveCredit = resolve
          })
          return HttpResponse.json({ credit_amount: 10 })
        }),
      )
    })
    renderPage(LOCAL_BRANCH.id)

    expect(screen.queryByText('Você não possui créditos suficientes.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()

    await handlerReady
    resolveCredit()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enviar' })).toBeEnabled())
    expect(screen.queryByText('Você não possui créditos suficientes.')).not.toBeInTheDocument()
  })

  it('shows a distinct error message and disables submit when the branch fails to load', async () => {
    server.use(http.get('*/users/:firebaseId/branches', () => new HttpResponse(null, { status: 500 })))
    renderPage(LOCAL_BRANCH.id)

    expect(
      await screen.findByText('Não foi possível carregar os dados da filial.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Você não possui créditos suficientes.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()
  })

  it('shows an error message and disables submit when the credit balance fails to load', async () => {
    server.use(http.get('*/users/:firebaseId', () => new HttpResponse(null, { status: 500 })))
    renderPage(LOCAL_BRANCH.id)

    expect(
      await screen.findByText('Não foi possível carregar o saldo de créditos.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()
  })

  it('shows a zero-credits message and disables submit when the account has no credits', async () => {
    server.use(
      http.get('*/users/:firebaseId', () => HttpResponse.json({ credit_amount: 0 })),
    )
    renderPage(LOCAL_BRANCH.id)

    expect(
      await screen.findByText('Você não possui créditos suficientes.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()
  })

  it('shows an error message and disables submit when the orthodontists list fails to load', async () => {
    server.use(http.get('*/users', () => new HttpResponse(null, { status: 500 })))
    renderPage(LOCAL_BRANCH.id)

    expect(
      await screen.findByText('Não foi possível carregar a lista de ortodontistas.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()
  })

  it('creates the service order with the real request shape and returns to the list', async () => {
    const user = userEvent.setup()
    let capturedBody: {
      orthodontist_firebase_id?: string
      service_order?: Record<string, unknown>
    } | null = null
    let capturedPatientFirebaseId: string | undefined
    let capturedPatientBody: unknown = null
    let capturedCreditPatchBody: unknown = null
    server.use(
      http.post('*/branches/:branchId/service_orders', async ({ request }) => {
        capturedBody = (await request.json()) as typeof capturedBody
        return HttpResponse.json(rawServiceOrder())
      }),
      http.patch('*/users/:firebaseId', async ({ request }) => {
        capturedCreditPatchBody = await request.json()
        return HttpResponse.json({})
      }),
      http.post('*/users/:firebaseId/patients', async ({ params, request }) => {
        capturedPatientFirebaseId = params.firebaseId as string
        capturedPatientBody = await request.json()
        return HttpResponse.json({
          id: 777,
          name: 'Maria Silva',
          gender: 'Feminino',
          age: 14,
          user_id: 1,
          created_at: '2026-08-18T10:00:00.000Z',
          updated_at: '2026-08-18T10:00:00.000Z',
        })
      }),
    )
    renderPage(LOCAL_BRANCH.id)

    await fillRequiredFields(user, 'OS-09999')
    await user.click(screen.getByRole('radio', { name: 'Orto-cirúrgico' }))

    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('lista de ordens')).toBeInTheDocument()

    // Patient creation must be scoped to the identity of the orthodontist
    // selected on this form, not some other/default id.
    expect(capturedPatientFirebaseId).toBe('firebase_ortho_1')
    expect(capturedPatientBody).toMatchObject({
      name: 'Maria Silva',
      age: 14,
      gender: 'Feminino',
    })

    expect(capturedBody).not.toBeNull()
    expect(capturedBody!.orthodontist_firebase_id).toBe('firebase_ortho_1')
    expect(capturedBody!.service_order).toMatchObject({
      order_number: 'OS-09999',
      patient_name: 'Maria Silva',
      age: 14,
      dentition: 'permanent',
      opinion: 'ortho_surgical',
    })
    expect(capturedBody!.service_order!.patient_id).toBe('777')
    // Each field must be asserted against ITS OWN expected filename and the
    // shared branchId, so a field-swap or a missing branchId segment in the
    // storage path would make this test fail.
    expect(capturedBody!.service_order!.upper_arch).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/[0-9a-f-]{36}-superior\.stl$/,
    )
    expect(capturedBody!.service_order!.lower_arch).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/[0-9a-f-]{36}-inferior\.stl$/,
    )
    expect(capturedBody!.service_order!.profile_teleradiography).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/[0-9a-f-]{36}-perfil\.jpg$/,
    )
    expect(capturedBody!.service_order!.image1).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/[0-9a-f-]{36}-panoramica\.jpg$/,
    )
    expect(capturedBody!.service_order!.image2).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/[0-9a-f-]{36}-faciais\.jpg$/,
    )
    expect(capturedBody!.service_order).not.toHaveProperty('image3')

    expect(capturedCreditPatchBody).toEqual({ credit_amount: 9 })
  })

  it('deducts the credit before creating the service order, not after', async () => {
    const user = userEvent.setup()
    let creditPatchCalled = false
    let osCreateCalled = false
    server.use(
      http.patch('*/users/:firebaseId', () => {
        creditPatchCalled = true
        expect(osCreateCalled).toBe(false)
        return HttpResponse.json({})
      }),
      http.post('*/branches/:branchId/service_orders', () => {
        osCreateCalled = true
        expect(creditPatchCalled).toBe(true)
        return HttpResponse.json(rawServiceOrder())
      }),
    )
    renderPage(LOCAL_BRANCH.id)

    await fillRequiredFields(user, 'OS-01111')
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('lista de ordens')).toBeInTheDocument()
    expect(creditPatchCalled).toBe(true)
    expect(osCreateCalled).toBe(true)
  })

  it('shows an inline error and does not create the patient or the service order when the credit deduction fails', async () => {
    const user = userEvent.setup()
    let patientCreateCalled = false
    let osCreateCalled = false
    server.use(
      http.patch('*/users/:firebaseId', () => new HttpResponse(null, { status: 500 })),
      http.post('*/users/:firebaseId/patients', () => {
        patientCreateCalled = true
        return HttpResponse.json({
          id: 777,
          name: 'Maria Silva',
          gender: 'Feminino',
          age: 14,
          user_id: 1,
          created_at: '2026-08-18T10:00:00.000Z',
          updated_at: '2026-08-18T10:00:00.000Z',
        })
      }),
      http.post('*/branches/:branchId/service_orders', () => {
        osCreateCalled = true
        return HttpResponse.json(rawServiceOrder())
      }),
    )
    renderPage(LOCAL_BRANCH.id)

    await fillRequiredFields(user, 'OS-01212')
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(
      await screen.findByText('Não foi possível utilizar seu crédito. Tente novamente.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('lista de ordens')).not.toBeInTheDocument()
    expect(patientCreateCalled).toBe(false)
    expect(osCreateCalled).toBe(false)
  })

  it('submits with an existing patient, skipping patient creation entirely', async () => {
    const user = userEvent.setup()
    let patientCreateCalled = false
    let capturedBody: { service_order?: Record<string, unknown> } | null = null
    server.use(
      http.post('*/users/:firebaseId/patients', () => {
        patientCreateCalled = true
        return HttpResponse.json({
          id: 999,
          name: 'Não deveria ser usado',
          gender: 'Masculino',
          age: 1,
          user_id: 1,
          created_at: '2026-08-18T10:00:00.000Z',
          updated_at: '2026-08-18T10:00:00.000Z',
        })
      }),
      http.post('*/branches/:branchId/service_orders', async ({ request }) => {
        capturedBody = (await request.json()) as typeof capturedBody
        return HttpResponse.json(rawServiceOrder())
      }),
    )
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await waitFor(() => expect(screen.getByLabelText('Paciente')).not.toBeDisabled())
    await user.click(screen.getByLabelText('Paciente'))
    await user.click(await screen.findByText('Paciente Existente (10 anos)'))
    await user.type(screen.getByLabelText('Ordem de Serviço / Número / Registro'), 'OS-04444')
    await user.upload(
      screen.getByLabelText('Envio do escaneamento do arco superior'),
      makeFile('superior.stl'),
    )
    await user.upload(
      screen.getByLabelText('Envio do escaneamento do arco inferior'),
      makeFile('inferior.stl'),
    )
    await user.upload(screen.getByLabelText('Envio telerradiografia de perfil'), makeFile('perfil.jpg'))
    await user.upload(screen.getByLabelText('Imagem Panorâmica'), makeImageFile('panoramica.jpg'))
    await user.upload(screen.getByLabelText('Fotografias Faciais'), makeImageFile('faciais.jpg'))

    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('lista de ordens')).toBeInTheDocument()
    expect(patientCreateCalled).toBe(false)
    expect(capturedBody!.service_order!.patient_id).toBe('501')
    expect(capturedBody!.service_order!.patient_name).toBe('Paciente Existente')
    expect(capturedBody!.service_order!.age).toBe(10)
  })

  it('shows an inline error and does not create the service order when patient creation fails', async () => {
    const user = userEvent.setup()
    let osCreateCalled = false
    server.use(
      http.post('*/users/:firebaseId/patients', () => new HttpResponse(null, { status: 500 })),
      http.post('*/branches/:branchId/service_orders', () => {
        osCreateCalled = true
        return HttpResponse.json(rawServiceOrder())
      }),
    )
    renderPage(LOCAL_BRANCH.id)

    await fillRequiredFields(user, 'OS-03333')
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(
      await screen.findByText('Não foi possível cadastrar o paciente. Tente novamente.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('lista de ordens')).not.toBeInTheDocument()
    expect(osCreateCalled).toBe(false)
  })

  it('reuses the already-created patient on a retry after a later failure, without re-posting it', async () => {
    const user = userEvent.setup()
    let patientCreateCallCount = 0
    let serviceOrderCallCount = 0
    server.use(
      http.post('*/users/:firebaseId/patients', () => {
        patientCreateCallCount += 1
        return HttpResponse.json({
          id: 777,
          name: 'Maria Silva',
          gender: 'Feminino',
          age: 14,
          user_id: 1,
          created_at: '2026-08-18T10:00:00.000Z',
          updated_at: '2026-08-18T10:00:00.000Z',
        })
      }),
      http.post('*/branches/:branchId/service_orders', () => {
        serviceOrderCallCount += 1
        if (serviceOrderCallCount === 1) {
          return new HttpResponse(null, { status: 500 })
        }
        return HttpResponse.json(rawServiceOrder())
      }),
    )
    renderPage(LOCAL_BRANCH.id)

    await fillRequiredFields(user, 'OS-02222')
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    // First attempt: patient creation succeeds, but OS creation fails —
    // the button re-enables once the failed mutation settles.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enviar' })).toBeEnabled())
    expect(patientCreateCallCount).toBe(1)
    expect(serviceOrderCallCount).toBe(1)

    // Retry with the same inputs: must reuse the cached patient, not POST again.
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('lista de ordens')).toBeInTheDocument()
    expect(patientCreateCallCount).toBe(1)
    expect(serviceOrderCallCount).toBe(2)
  })

  it('creates the service order without requiring any of the three optional images', async () => {
    const user = userEvent.setup()
    server.use(
      http.post('*/branches/:branchId/service_orders', () => HttpResponse.json(rawServiceOrder())),
    )
    renderPage(LOCAL_BRANCH.id)

    await fillRequiredFields(user, 'OS-06666')
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('lista de ordens')).toBeInTheDocument()
  })

  it('uploads and sends the optional intraoral photographs when attached', async () => {
    const user = userEvent.setup()
    let capturedBody: { service_order?: Record<string, unknown> } | null = null
    server.use(
      http.post('*/branches/:branchId/service_orders', async ({ request }) => {
        capturedBody = (await request.json()) as typeof capturedBody
        return HttpResponse.json(rawServiceOrder())
      }),
    )
    renderPage(LOCAL_BRANCH.id)

    await fillRequiredFields(user, 'OS-05555')
    await user.upload(
      screen.getByLabelText('Fotografias Intraorais (opcional)'),
      makeImageFile('intraorais.jpg'),
    )

    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('lista de ordens')).toBeInTheDocument()

    expect(capturedBody!.service_order!.image3).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/[0-9a-f-]{36}-intraorais\.jpg$/,
    )
  })

  it('shows an inline error next to the orthodontist field when the orthodontist is not found', async () => {
    const user = userEvent.setup()
    server.use(
      http.post('*/branches/:branchId/service_orders', () =>
        HttpResponse.json({ error: 'orthodontist not found' }, { status: 404 }),
      ),
    )
    renderPage(LOCAL_BRANCH.id)

    await fillRequiredFields(user, 'OS-07777')

    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('Ortodontista não encontrado.')).toBeInTheDocument()
    expect(screen.queryByText('lista de ordens')).not.toBeInTheDocument()
  })

  it('shows an error message and does not create the service order when a file upload fails', async () => {
    const user = userEvent.setup()
    mockedUploadBytes.mockRejectedValueOnce(new Error('network error'))
    let postCalled = false
    server.use(
      http.post('*/branches/:branchId/service_orders', () => {
        postCalled = true
        return HttpResponse.json(rawServiceOrder())
      }),
    )
    renderPage(LOCAL_BRANCH.id)

    await fillRequiredFields(user, 'OS-08888')

    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(
      await screen.findByText('Não foi possível enviar os arquivos. Tente novamente.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('lista de ordens')).not.toBeInTheDocument()
    expect(postCalled).toBe(false)
  })
})
