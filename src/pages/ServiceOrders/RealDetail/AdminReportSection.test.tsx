import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage'
import { toast } from 'sonner'
import AdminReportSection from './AdminReportSection'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null }, storage: {} }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('firebase/storage', () => ({
  ref: vi.fn(),
  uploadBytes: vi.fn(),
  getDownloadURL: vi.fn(),
}))

const mockedRef = vi.mocked(ref)
const mockedUploadBytes = vi.mocked(uploadBytes)
const mockedGetDownloadURL = vi.mocked(getDownloadURL)

function makeFile(name: string) {
  return new File(['conteudo'], name, { type: 'application/pdf' })
}

function renderSection(branchId = 'branch-1', serviceOrderId = 'os-1') {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <AdminReportSection branchId={branchId} serviceOrderId={serviceOrderId} />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  mockedRef.mockReset()
  mockedUploadBytes.mockReset()
  mockedGetDownloadURL.mockReset()
  mockedRef.mockImplementation((_storage, path) => ({ fullPath: path }) as never)
  mockedUploadBytes.mockResolvedValue({} as never)
  mockedGetDownloadURL.mockImplementation(
    async (fileRef) => `https://storage.test/${(fileRef as { fullPath: string }).fullPath}`,
  )
  vi.mocked(toast.success).mockClear()
  vi.mocked(toast.error).mockClear()
})

describe('AdminReportSection', () => {
  it('renders the section heading and both file fields', () => {
    renderSection()

    expect(
      screen.getByRole('heading', { name: 'Relatório de Programação' }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Relatório do Sumário')).toBeInTheDocument()
    expect(screen.getByLabelText('Alternativa do Plano de Tratamento')).toBeInTheDocument()
  })

  it('disables the send button until both files are selected', async () => {
    const user = userEvent.setup()
    renderSection()

    expect(screen.getByRole('button', { name: 'Enviar Relatórios' })).toBeDisabled()

    await user.upload(screen.getByLabelText('Relatório do Sumário'), makeFile('sumario.pdf'))
    expect(screen.getByRole('button', { name: 'Enviar Relatórios' })).toBeDisabled()

    await user.upload(
      screen.getByLabelText('Alternativa do Plano de Tratamento'),
      makeFile('alternativa.pdf'),
    )
    expect(screen.getByRole('button', { name: 'Enviar Relatórios' })).toBeEnabled()
  })

  it('uploads both files to Firebase Storage under the branch, shows a success toast, and clears the fields', async () => {
    const user = userEvent.setup()
    renderSection('branch-1')

    await user.upload(screen.getByLabelText('Relatório do Sumário'), makeFile('sumario.pdf'))
    await user.upload(
      screen.getByLabelText('Alternativa do Plano de Tratamento'),
      makeFile('alternativa.pdf'),
    )
    await user.click(screen.getByRole('button', { name: 'Enviar Relatórios' }))

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Relatórios enviados com sucesso.'),
    )

    expect(mockedUploadBytes).toHaveBeenCalledTimes(2)
    expect(mockedRef).toHaveBeenCalledWith(
      expect.anything(),
      expect.stringMatching(
        /^service-orders\/branch-1\/os-1\/reports\/[0-9a-f-]{36}-sumario\.pdf$/,
      ),
    )
    expect(mockedRef).toHaveBeenCalledWith(
      expect.anything(),
      expect.stringMatching(
        /^service-orders\/branch-1\/os-1\/reports\/[0-9a-f-]{36}-alternativa\.pdf$/,
      ),
    )
    expect(screen.queryByText('sumario.pdf')).not.toBeInTheDocument()
    expect(screen.queryByText('alternativa.pdf')).not.toBeInTheDocument()
  })

  it('shows an inline error and keeps the selected files when a file upload fails', async () => {
    const user = userEvent.setup()
    mockedUploadBytes.mockRejectedValueOnce(new Error('network error'))
    renderSection()

    await user.upload(screen.getByLabelText('Relatório do Sumário'), makeFile('sumario.pdf'))
    await user.upload(
      screen.getByLabelText('Alternativa do Plano de Tratamento'),
      makeFile('alternativa.pdf'),
    )
    await user.click(screen.getByRole('button', { name: 'Enviar Relatórios' }))

    expect(
      await screen.findByText('Não foi possível enviar os relatórios. Tente novamente.'),
    ).toBeInTheDocument()
    expect(screen.getByText('sumario.pdf')).toBeInTheDocument()
    expect(toast.success).not.toHaveBeenCalled()
  })
})
