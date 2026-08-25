import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage'
import ImagesSection from './ImagesSection'
import type { RealServiceOrder } from '@/@types'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null }, storage: {} }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('firebase/storage', () => ({
  ref: vi.fn(),
  uploadBytes: vi.fn(),
  getDownloadURL: vi.fn(),
  deleteObject: vi.fn(),
}))

const mockedRef = vi.mocked(ref)
const mockedUploadBytes = vi.mocked(uploadBytes)
const mockedGetDownloadURL = vi.mocked(getDownloadURL)
const mockedDeleteObject = vi.mocked(deleteObject)

function makeFile(name: string) {
  return new File(['conteudo'], name, { type: 'image/jpeg' })
}

function jsonResponse(body: object, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function makeServiceOrder(overrides: Partial<RealServiceOrder> = {}): RealServiceOrder {
  return {
    id: 'os-1',
    branchId: 'branch-1',
    orthodontistId: 'orth-1',
    orderNumber: 'OS-2026-001',
    status: 'sent',
    requestDate: '2026-08-08',
    responseDate: null,
    patientName: 'Maria Silva',
    age: 14,
    dentition: 'mixed',
    opinion: 'ortho_surgical',
    upperArch: null,
    lowerArch: null,
    profileTeleradiography: null,
    reportUrl: null,
    reportSummaryUrl: null,
    image1: null,
    image2: null,
    image3: null,
    createdAt: '2026-08-08T10:00:00.000Z',
    updatedAt: '2026-08-08T10:00:00.000Z',
    branch: { id: 'branch-1', documentationCenterId: 'dc-1', name: 'Filial Paulista' },
    orthodontist: {
      id: 'orth-1',
      name: 'Dr. Exemplo',
      email: 'exemplo@clinicabr.com',
      phoneNumber: '(11) 99999-9999',
      specialty: 'Ortodontia',
      firebaseId: 'firebase_123456',
    },
    ...overrides,
  }
}

function renderSection(os: RealServiceOrder) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <ImagesSection os={os} />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  mockedRef.mockReset()
  mockedUploadBytes.mockReset()
  mockedGetDownloadURL.mockReset()
  mockedDeleteObject.mockReset()
  mockedRef.mockImplementation((_storage, path) => ({ fullPath: path }) as never)
  mockedUploadBytes.mockResolvedValue({} as never)
  mockedGetDownloadURL.mockImplementation(
    async (fileRef) => `https://storage.test/${(fileRef as { fullPath: string }).fullPath}`,
  )
  mockedDeleteObject.mockResolvedValue(undefined as never)
  vi.stubGlobal('fetch', vi.fn())
  vi.mocked(fetch).mockResolvedValue(jsonResponse({ id: 'os-1' }))
})

describe('ImagesSection', () => {
  it('renders the section heading and all three image slots', () => {
    renderSection(makeServiceOrder())

    expect(screen.getByRole('heading', { name: 'Imagens' })).toBeInTheDocument()
    expect(screen.getByLabelText('Imagem 01')).toBeInTheDocument()
    expect(screen.getByLabelText('Imagem 02')).toBeInTheDocument()
    expect(screen.getByLabelText('Imagem 03')).toBeInTheDocument()
  })

  it('restricts each slot to image files', () => {
    renderSection(makeServiceOrder())

    expect(screen.getByLabelText('Imagem 01')).toHaveAttribute('accept', 'image/*')
    expect(screen.getByLabelText('Imagem 02')).toHaveAttribute('accept', 'image/*')
    expect(screen.getByLabelText('Imagem 03')).toHaveAttribute('accept', 'image/*')
  })

  it('uploads and persists a single image, never touching status', async () => {
    const user = userEvent.setup()
    renderSection(makeServiceOrder())

    await user.upload(screen.getByLabelText('Imagem 01'), makeFile('imagem1.jpg'))
    await user.click(screen.getByRole('button', { name: 'Enviar Imagem 01' }))

    await waitFor(() => expect(fetch).toHaveBeenCalled())
    expect(fetch).toHaveBeenCalledTimes(1)

    expect(mockedRef).toHaveBeenCalledWith(
      expect.anything(),
      expect.stringMatching(
        /^service-orders\/branch-1\/os-1\/images\/[0-9a-f-]{36}-imagem1\.jpg$/,
      ),
    )

    const patchCall = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === 'PATCH')
    const body = JSON.parse(patchCall![1]!.body as string)
    expect(patchCall?.[0]).toContain('/service_orders/os-1')
    expect(body.service_order.image1).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/os-1\/images\/[0-9a-f-]{36}-imagem1\.jpg$/,
    )
    expect(body.service_order.status).toBeUndefined()
    expect(mockedDeleteObject).not.toHaveBeenCalled()
  })

  it('deletes the previous file after replacing an already-sent image', async () => {
    const user = userEvent.setup()
    const oldUrl = 'https://storage.test/service-orders/branch-1/os-1/images/OLD-imagem1.jpg'
    renderSection(makeServiceOrder({ image1: oldUrl }))

    await user.click(screen.getByRole('button', { name: 'Substituir Imagem 01' }))
    await user.upload(screen.getByLabelText('Imagem 01'), makeFile('novo-imagem1.jpg'))
    await user.click(screen.getByRole('button', { name: 'Substituir Imagem 01' }))

    await waitFor(() => expect(fetch).toHaveBeenCalled())
    await waitFor(() => expect(mockedDeleteObject).toHaveBeenCalled())

    expect(mockedRef).toHaveBeenCalledWith(expect.anything(), oldUrl)
  })

  it('does not surface an error when deleting the old file after a successful replace fails', async () => {
    const user = userEvent.setup()
    const oldUrl = 'https://storage.test/service-orders/branch-1/os-1/images/OLD-imagem1.jpg'
    mockedDeleteObject.mockRejectedValue(new Error('not-found'))
    renderSection(makeServiceOrder({ image1: oldUrl }))

    await user.click(screen.getByRole('button', { name: 'Substituir Imagem 01' }))
    await user.upload(screen.getByLabelText('Imagem 01'), makeFile('novo-imagem1.jpg'))
    await user.click(screen.getByRole('button', { name: 'Substituir Imagem 01' }))

    await waitFor(() => expect(fetch).toHaveBeenCalled())
    await waitFor(() => expect(mockedDeleteObject).toHaveBeenCalled())

    expect(
      screen.queryByText('Não foi possível enviar o arquivo. Tente novamente.'),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver arquivo: Imagem 01' })).toBeInTheDocument()
  })

  it('keeps the selected file and does not delete anything when persisting fails', async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ error: 'server error' }, 500))
    renderSection(makeServiceOrder())

    await user.upload(screen.getByLabelText('Imagem 01'), makeFile('imagem1.jpg'))
    await user.click(screen.getByRole('button', { name: 'Enviar Imagem 01' }))

    expect(
      await screen.findByText('Não foi possível enviar o arquivo. Tente novamente.'),
    ).toBeInTheDocument()
    expect(screen.getByText('imagem1.jpg')).toBeInTheDocument()
    expect(mockedDeleteObject).not.toHaveBeenCalled()
  })
})
