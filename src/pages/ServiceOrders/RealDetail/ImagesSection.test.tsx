import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage'
import ImagesSection from './ImagesSection'
import type { RealServiceOrder } from '@/@types'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null }, storage: {} }))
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
})

describe('ImagesSection', () => {
  it('renders the section heading and all three image slots', () => {
    renderSection(makeServiceOrder())

    expect(screen.getByRole('heading', { name: 'Imagens' })).toBeInTheDocument()
    expect(screen.getByLabelText('Imagem 01')).toBeInTheDocument()
    expect(screen.getByLabelText('Imagem 02')).toBeInTheDocument()
    expect(screen.getByLabelText('Imagem 03')).toBeInTheDocument()
  })

  it('shows a hint that uploads are not yet saved permanently', () => {
    renderSection(makeServiceOrder())

    expect(
      screen.getByText('As imagens enviadas ainda não são salvas permanentemente.'),
    ).toBeInTheDocument()
  })

  it('restricts each slot to image files', () => {
    renderSection(makeServiceOrder())

    expect(screen.getByLabelText('Imagem 01')).toHaveAttribute('accept', 'image/*')
    expect(screen.getByLabelText('Imagem 02')).toHaveAttribute('accept', 'image/*')
    expect(screen.getByLabelText('Imagem 03')).toHaveAttribute('accept', 'image/*')
  })

  it('uploads an image to Storage and shows it as sent, without calling the backend', async () => {
    const user = userEvent.setup()
    renderSection(makeServiceOrder())

    await user.upload(screen.getByLabelText('Imagem 01'), makeFile('imagem1.jpg'))
    await user.click(screen.getByRole('button', { name: 'Enviar Imagem 01' }))

    const link = await screen.findByRole('link', { name: 'Ver arquivo: Imagem 01' })
    expect(link.getAttribute('href')).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/os-1\/images\/[0-9a-f-]{36}-imagem1\.jpg$/,
    )
    expect(mockedRef).toHaveBeenCalledWith(
      expect.anything(),
      expect.stringMatching(
        /^service-orders\/branch-1\/os-1\/images\/[0-9a-f-]{36}-imagem1\.jpg$/,
      ),
    )
    expect(fetch).not.toHaveBeenCalled()
  })

  it('deletes the previous file after replacing an already-sent image', async () => {
    const user = userEvent.setup()
    renderSection(makeServiceOrder())

    await user.upload(screen.getByLabelText('Imagem 01'), makeFile('imagem1.jpg'))
    await user.click(screen.getByRole('button', { name: 'Enviar Imagem 01' }))
    const firstUrl = (
      await screen.findByRole('link', { name: 'Ver arquivo: Imagem 01' })
    ).getAttribute('href')

    await user.click(screen.getByRole('button', { name: 'Substituir Imagem 01' }))
    await user.upload(screen.getByLabelText('Imagem 01'), makeFile('imagem1-nova.jpg'))
    await user.click(screen.getByRole('button', { name: 'Substituir Imagem 01' }))

    await waitFor(() => expect(mockedDeleteObject).toHaveBeenCalled())
    expect(mockedRef).toHaveBeenCalledWith(expect.anything(), firstUrl)
  })

  it('shows an inline error and keeps the selected file when the upload fails', async () => {
    const user = userEvent.setup()
    mockedUploadBytes.mockRejectedValue(new Error('network error'))
    renderSection(makeServiceOrder())

    await user.upload(screen.getByLabelText('Imagem 02'), makeFile('imagem2.jpg'))
    await user.click(screen.getByRole('button', { name: 'Enviar Imagem 02' }))

    expect(
      await screen.findByText('Não foi possível enviar o arquivo. Tente novamente.'),
    ).toBeInTheDocument()
    expect(screen.getByText('imagem2.jpg')).toBeInTheDocument()
    expect(mockedDeleteObject).not.toHaveBeenCalled()
  })
})
