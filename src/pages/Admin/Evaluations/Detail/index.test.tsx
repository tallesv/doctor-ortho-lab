import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router'
import AdminEvaluationDetailPage from './index'
import { useLabEvaluationQuery, useUploadEvaluationReportMutation } from '@/shared/api/LabEvaluations'
import { useFileDelete, useFileUpload } from '@/hooks/useFileUpload'
import { ApiError } from '@/client/api'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/shared/api/LabEvaluations')
vi.mock('@/hooks/useFileUpload')

const evaluation = {
  id: '4',
  status: 'requested',
  takenOn: '2026-11-20',
  dentition: 'permanent',
  opinion: 'orthodontic',
  createdAt: '2026-11-21T13:00:00.000Z',
  answeredAt: null,
  patient: { id: '9', name: 'Maria Silva' },
  documentationCenter: { id: '2', name: 'Centro Paulista' },
  requestedBy: { id: '1', name: 'Dr. Exemplo' },
  documents: [
    { id: '1', category: 'photograph', slot: 'facial_profile', url: 'https://s/p.jpg?alt=media', takenOn: '2026-11-20', createdBy: null },
    { id: '2', category: 'tomography', slot: 'tomography_total', url: 'https://s/t.zip?alt=media', takenOn: '2026-11-20', createdBy: null },
    { id: '3', category: 'report', slot: 'report_ortho_face', url: 'https://s/old.pdf', takenOn: '2026-11-20', createdBy: null },
  ],
}

const uploadFile = vi.fn()
const deleteFile = vi.fn()
const sendReport = vi.fn()

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/admin/avaliacoes/4']}>
      <Routes>
        <Route path="/admin/avaliacoes/:id" element={<AdminEvaluationDetailPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('AdminEvaluationDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('crypto', { randomUUID: () => 'uuid-1' })
    uploadFile.mockResolvedValue('https://s/new.pdf')
    deleteFile.mockResolvedValue(undefined)
    sendReport.mockResolvedValue({})
    vi.mocked(useLabEvaluationQuery).mockReturnValue({ data: evaluation, isLoading: false, isError: false } as never)
    vi.mocked(useUploadEvaluationReportMutation).mockReturnValue({ mutateAsync: sendReport } as never)
    vi.mocked(useFileUpload).mockReturnValue({ mutateAsync: uploadFile } as never)
    vi.mocked(useFileDelete).mockReturnValue({ mutateAsync: deleteFile } as never)
  })

  it('shows the header and the documentation grouped by category', () => {
    renderPage()
    expect(screen.getByText('Maria Silva')).toBeInTheDocument()
    expect(screen.getByText('Centro Paulista')).toBeInTheDocument()
    expect(screen.getByText('20/11/2026')).toBeInTheDocument()
    expect(screen.getByText('Permanente')).toBeInTheDocument()
    expect(screen.getByText('Ortodôntico')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Fotografias' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Tomografias' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Miniatura de Facial perfil/ })).toHaveAttribute('src', 'https://s/p.jpg?alt=media')
    expect(screen.getByRole('link', { name: 'Abrir: Tomografia total' })).toHaveAttribute('href', 'https://s/t.zip?alt=media')
  })

  it('lists the five report slots with send or replace', () => {
    renderPage()
    expect(screen.getAllByText('Enviar')).toHaveLength(4)
    expect(screen.getAllByText('Substituir')).toHaveLength(1)
    expect(screen.getAllByText('Aguardando envio')).toHaveLength(4)
  })

  it('uploads to Storage then calls the mutation with the slot and url', async () => {
    const user = userEvent.setup()
    renderPage()
    const file = new File(['x'], 'sumario.pdf', { type: 'application/pdf' })
    const input = screen.getByLabelText(/^Enviar: .*diagn/i)
    await user.upload(input, file)
    await waitFor(() => expect(sendReport).toHaveBeenCalledWith({ slot: 'report_ortho_plan_diagnosis', url: 'https://s/new.pdf' }))
    expect(uploadFile).toHaveBeenCalledWith({ file, path: 'lab-evaluations/4/uuid-1-sumario.pdf' })
    expect(deleteFile).not.toHaveBeenCalled()
  })

  it('deletes the new file when the API answers with an error', async () => {
    sendReport.mockRejectedValue(new ApiError(422, '422', { errors: ['x'] }))
    const user = userEvent.setup()
    renderPage()
    await user.upload(screen.getByLabelText(/^Enviar: .*diagn/i), new File(['x'], 'a.pdf', { type: 'application/pdf' }))
    await waitFor(() => expect(deleteFile).toHaveBeenCalledWith('https://s/new.pdf'))
    expect(deleteFile).toHaveBeenCalledTimes(1)
  })

  it('keeps the new file on a network error (the server may have saved it)', async () => {
    sendReport.mockRejectedValue(new TypeError('Failed to fetch'))
    const user = userEvent.setup()
    renderPage()
    const input = screen.getByLabelText(/^Enviar: .*diagn/i)
    await user.upload(input, new File(['x'], 'a.pdf', { type: 'application/pdf' }))
    await waitFor(() => expect(sendReport).toHaveBeenCalled())
    await waitFor(() => expect(input).not.toBeDisabled())
    expect(deleteFile).not.toHaveBeenCalled()
  })

  it('does not call the API nor delete anything when the Storage upload fails', async () => {
    uploadFile.mockRejectedValue(new Error('storage'))
    const user = userEvent.setup()
    renderPage()
    const input = screen.getByLabelText(/^Enviar: .*diagn/i)
    await user.upload(input, new File(['x'], 'a.pdf', { type: 'application/pdf' }))
    await waitFor(() => expect(uploadFile).toHaveBeenCalled())
    await waitFor(() => expect(input).not.toBeDisabled())
    expect(sendReport).not.toHaveBeenCalled()
    expect(deleteFile).not.toHaveBeenCalled()
  })

  it('keeps the previous file after a successful replace (dentist copies point to it)', async () => {
    const user = userEvent.setup()
    renderPage()
    const input = screen.getByLabelText(/^Substituir:/)
    await user.upload(input, new File(['x'], 'b.pdf', { type: 'application/pdf' }))
    await waitFor(() => expect(sendReport).toHaveBeenCalledWith({ slot: 'report_ortho_face', url: 'https://s/new.pdf' }))
    await waitFor(() => expect(input).not.toBeDisabled())
    expect(deleteFile).not.toHaveBeenCalled()
  })

  it('keeps the previous file when the replace fails', async () => {
    sendReport.mockRejectedValue(new ApiError(422, '422', { errors: ['x'] }))
    const user = userEvent.setup()
    renderPage()
    await user.upload(screen.getByLabelText(/^Substituir:/), new File(['x'], 'b.pdf', { type: 'application/pdf' }))
    await waitFor(() => expect(deleteFile).toHaveBeenCalledWith('https://s/new.pdf'))
    expect(deleteFile).not.toHaveBeenCalledWith('https://s/old.pdf')
  })

  it('renders a dash when the center and the requester are null', () => {
    vi.mocked(useLabEvaluationQuery).mockReturnValue({
      data: { ...evaluation, documentationCenter: null, requestedBy: null },
      isLoading: false,
      isError: false,
    } as never)
    renderPage()
    expect(screen.getByText('Maria Silva')).toBeInTheDocument()
    const center = screen.getByText('Centro').closest('div')!
    expect(within(center).getByText('—')).toBeInTheDocument()
  })

  it('shows an error state', () => {
    vi.mocked(useLabEvaluationQuery).mockReturnValue({ data: undefined, isLoading: false, isError: true } as never)
    renderPage()
    expect(within(screen.getByRole('alert')).getByText('Não foi possível carregar a avaliação.')).toBeInTheDocument()
  })
})
