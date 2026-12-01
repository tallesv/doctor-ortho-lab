import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { toast } from 'sonner'
import DocumentsTab from './DocumentsTab'
import { isImageUrl } from './isImageUrl'
import {
  usePatientDocumentsQuery,
  useUpdatePatientDocumentMutation,
  useDeletePatientDocumentMutation,
} from '@/shared/api/PatientDocuments'
import { useDocumentUpload } from './useDocumentUpload'
import {
  useCreateDocumentShipmentMutation,
  useDeleteDocumentShipmentMutation,
  useDocumentShipmentsQuery,
} from '@/shared/api/DocumentShipments'
import { useCenterPatientQuery } from '@/shared/api/CenterPatients'
import { useOrthodontistsQuery } from '@/shared/api/Users/useOrthodontistsQuery'
import { useUserClinicsQuery } from '@/shared/api/Users/useUserClinicsQuery'
import { todayDateOnly } from '@/utils/todayDateOnly'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/shared/api/PatientDocuments')
vi.mock('./useDocumentUpload')
vi.mock('@/shared/api/DocumentShipments')
vi.mock('@/shared/api/CenterPatients')
vi.mock('@/shared/api/Users/useOrthodontistsQuery')
vi.mock('@/shared/api/Users/useUserClinicsQuery')
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const upload = vi.fn()
const deleteMutate = vi.fn()
const updateMutate = vi.fn()
const createShipment = vi.fn()
let shipments: unknown[] = []
const shipment = (id: string, takenOn: string, name: string) => ({
  id,
  takenOn,
  recipient: { id: `r${id}`, name, email: 'x@x.com' },
  clinic: { id: 'c', name: 'Clínica A' },
  targetPatientId: '1',
  createdAt: '',
})

function doc(
  id: string,
  takenOn: string,
  slot = 'facial_profile',
  category = 'photograph',
  url = 'https://x/a.png?alt=media&token=t',
) {
  return {
    id,
    patientId: '5',
    category,
    slot,
    url,
    takenOn,
    createdAt: '',
    createdBy: null,
    locked: false,
  }
}

let byCategory: Record<string, unknown[]> = {}

beforeEach(() => {
  vi.resetAllMocks()
  byCategory = {}
  shipments = []
  createShipment.mockResolvedValue({})
  vi.mocked(useDocumentShipmentsQuery).mockImplementation((() => ({ data: shipments })) as never)
  vi.mocked(useCreateDocumentShipmentMutation).mockReturnValue({ mutateAsync: createShipment } as never)
  vi.mocked(useDeleteDocumentShipmentMutation).mockReturnValue({ mutate: vi.fn() } as never)
  vi.mocked(useCenterPatientQuery).mockReturnValue({
    data: { requestingDentist: { id: '9', name: 'Dra. Bia', email: 'bia@x.com' } },
  } as never)
  vi.mocked(useOrthodontistsQuery).mockReturnValue({ data: [], isLoading: false } as never)
  vi.mocked(useUserClinicsQuery).mockReturnValue({ data: [] } as never)
  upload.mockResolvedValue(true)
  vi.mocked(usePatientDocumentsQuery).mockImplementation(((_id: string, category: string) => ({
    data: byCategory[category] ?? [],
    isSuccess: true,
    isError: false,
  })) as never)
  vi.mocked(useDocumentUpload).mockReturnValue({
    upload,
    busy: false,
  } as never)
  vi.mocked(useUpdatePatientDocumentMutation).mockReturnValue({
    mutate: updateMutate,
  } as never)
  vi.mocked(useDeletePatientDocumentMutation).mockReturnValue({
    mutate: deleteMutate,
  } as never)
})

// The code after `await upload(...)` runs in later microtasks/macrotasks: let it
// finish before asserting that nothing was created.
const flushUpload = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)))

const fileInputs = (c: HTMLElement) => c.querySelectorAll('input[type="file"]')

describe('DocumentsTab', () => {
  it('while loading shows the status and no upload inputs', () => {
    vi.mocked(usePatientDocumentsQuery).mockReturnValue({
      data: undefined,
      isSuccess: false,
      isError: false,
    } as never)
    const { container } = render(<DocumentsTab patientId="5" />)
    expect(screen.getByRole('status')).toHaveTextContent('Carregando')
    expect(fileInputs(container)).toHaveLength(0)
    expect(screen.queryByRole('button', { name: /Incluir/ })).not.toBeInTheDocument()
  })

  it('on error shows the error text and no upload inputs', () => {
    vi.mocked(usePatientDocumentsQuery).mockReturnValue({
      data: undefined,
      isSuccess: false,
      isError: true,
    } as never)
    const { container } = render(<DocumentsTab patientId="5" />)
    expect(screen.getByText('Não foi possível carregar os documentos.')).toBeInTheDocument()
    expect(fileInputs(container)).toHaveLength(0)
    expect(screen.queryByRole('button', { name: /Incluir/ })).not.toBeInTheDocument()
  })

  it('hides the date selector when a read-only category is empty', () => {
    render(<DocumentsTab patientId="5" />)
    fireEvent.click(screen.getByRole('tab', { name: 'Relatórios' }))
    expect(screen.queryByLabelText('Data da inclusão do arquivo')).not.toBeInTheDocument()
    expect(screen.getByText('Nenhum arquivo nesta categoria')).toBeInTheDocument()
  })

  it('Editar resets the draft on cancel and offers a legacy slot', () => {
    byCategory.radiograph = [doc('1', '2026-11-10', 'facial_profile', 'radiograph')]
    render(<DocumentsTab patientId="5" />)
    fireEvent.click(screen.getByRole('tab', { name: 'Radiografias' }))
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }))
    const slot = screen.getByLabelText('Posição') as HTMLSelectElement
    expect(Array.from(slot.options).map((o) => o.value)).toContain('facial_profile')
    expect(slot.value).toBe('facial_profile')
    fireEvent.change(slot, { target: { value: 'panoramic' } })
    fireEvent.change(screen.getByLabelText('Data'), {
      target: { value: '2026-11-11' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }))
    expect((screen.getByLabelText('Posição') as HTMLSelectElement).value).toBe('facial_profile')
    expect((screen.getByLabelText('Data') as HTMLInputElement).value).toBe('2026-11-10')
  })

  it('thumbnail has the slot label as alt', () => {
    byCategory.photograph = [doc('1', '2026-11-10')]
    render(<DocumentsTab patientId="5" />)
    expect(screen.getByRole('link', { name: 'Facial perfil' })).toBeInTheDocument()
  })

  it('shows the 6 sub-tabs and the 9 photograph squares with 5 stars', () => {
    const { container } = render(<DocumentsTab patientId="5" />)
    const names = ['Fotografias', 'Radiografias', 'Tomografias', 'Escaneamento', 'Relatórios', 'Laudos']
    for (const n of names) expect(screen.getByRole('tab', { name: n })).toBeInTheDocument()
    expect(container.querySelectorAll('section h3')).toHaveLength(9)
    expect(container.querySelectorAll('h3 span[aria-hidden]')).toHaveLength(5)
    expect(screen.getByText('Facial perfil')).toBeInTheDocument()
    expect(screen.getByText('Outras fotografias')).toBeInTheDocument()
  })

  it('uploads files picked in a slot with the selected date', () => {
    byCategory.photograph = [doc('1', '2026-11-10', 'facial_frontal')]
    render(<DocumentsTab patientId="5" />)
    const files = [new File(['a'], 'a.png'), new File(['b'], 'b.png')]
    fireEvent.change(screen.getByLabelText('Facial perfil'), {
      target: { files },
    })
    expect(upload).toHaveBeenCalledWith(files, {
      category: 'photograph',
      slot: 'facial_profile',
      takenOn: '2026-11-10',
    })
  })

  it('defaults to the most recent date and lists both dates', () => {
    byCategory.photograph = [doc('1', '2026-11-10'), doc('2', '2026-11-20')]
    render(<DocumentsTab patientId="5" />)
    const select = screen.getByLabelText('Data da inclusão do arquivo') as HTMLSelectElement
    expect(select.value).toBe('2026-11-20')
    expect(Array.from(select.options).map((o) => o.value)).toEqual(['2026-11-20', '2026-11-10'])
    expect(Array.from(select.options).map((o) => o.textContent)).toEqual(['20/11/2026', '10/11/2026'])
    fireEvent.change(select, { target: { value: '2026-11-10' } })
    fireEvent.change(screen.getByLabelText('Facial perfil'), {
      target: { files: [new File(['a'], 'a.png')] },
    })
    expect(upload.mock.calls[0][1].takenOn).toBe('2026-11-10')
  })

  it('new date starts today with max today; a future date disables uploads', () => {
    byCategory.photograph = [doc('1', '2026-11-10')]
    render(<DocumentsTab patientId="5" />)
    fireEvent.click(screen.getByRole('button', { name: 'Incluir novas fotografias' }))
    const input = screen.getByLabelText('Nova data') as HTMLInputElement
    const today = todayDateOnly()
    expect(input.value).toBe(today)
    expect(input.max).toBe(today)
    expect(screen.getByLabelText('Facial perfil')).toBeEnabled()
    fireEvent.change(input, { target: { value: '2999-01-01' } })
    expect(screen.getByLabelText('Facial perfil')).toBeDisabled()
  })

  it('after a successful upload into a new date, returns to the selector on that date', async () => {
    byCategory.photograph = [doc('1', '2026-11-20')]
    upload.mockImplementation(async (_f: File[], item: { takenOn: string }) => {
      byCategory.photograph = [doc('1', '2026-11-20'), doc('2', item.takenOn)]
      return true
    })
    render(<DocumentsTab patientId="5" />)
    fireEvent.click(screen.getByRole('button', { name: 'Incluir novas fotografias' }))
    fireEvent.change(screen.getByLabelText('Nova data'), {
      target: { value: '2026-11-15' },
    })
    fireEvent.change(screen.getByLabelText('Facial perfil'), {
      target: { files: [new File(['a'], 'a.png')] },
    })
    const select = (await screen.findByLabelText('Data da inclusão do arquivo')) as HTMLSelectElement
    expect(select.value).toBe('2026-11-15')
    expect(screen.queryByLabelText('Nova data')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Incluir novas fotografias' })).toBeInTheDocument()
  })

  it('Relatórios is read-only: 5 squares, "Aguardando envio", no inputs or actions', () => {
    byCategory.report = [doc('1', '2026-11-10', 'report_orthometric', 'report', 'https://x/r.pdf?alt=media')]
    const { container } = render(<DocumentsTab patientId="5" />)
    fireEvent.click(screen.getByRole('tab', { name: 'Relatórios' }))
    expect(container.querySelectorAll('section h3')).toHaveLength(5)
    expect(screen.getAllByText('Aguardando envio')).toHaveLength(4)
    expect(fileInputs(container)).toHaveLength(0)
    expect(screen.getByRole('link', { name: 'Abrir' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Apagar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Incluir/ })).not.toBeInTheDocument()
  })

  it('Laudos shows Laudo Pan, Laudo tomo and Outros laudos', () => {
    render(<DocumentsTab patientId="5" />)
    fireEvent.click(screen.getByRole('tab', { name: 'Laudos' }))
    for (const n of ['Laudo Pan', 'Laudo tomo', 'Outros laudos']) expect(screen.getByText(n)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Incluir novos laudos' })).toBeInTheDocument()
  })

  it('more than 50 files: toast and no upload', () => {
    render(<DocumentsTab patientId="5" />)
    const files = Array.from({ length: 51 }, (_, i) => new File(['x'], `f${i}.png`))
    fireEvent.change(screen.getByLabelText('Facial perfil'), {
      target: { files },
    })
    expect(toast.error).toHaveBeenCalledWith('Selecione até 50 arquivos por vez')
    expect(upload).not.toHaveBeenCalled()
  })

  it('switching sub-tab shows only that category dates', () => {
    byCategory.photograph = [doc('1', '2026-11-10')]
    byCategory.radiograph = [doc('2', '2026-10-05', 'panoramic', 'radiograph')]
    render(<DocumentsTab patientId="5" />)
    expect(screen.getByRole('option', { name: '10/11/2026' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Radiografias' }))
    expect(screen.getByRole('option', { name: '05/10/2026' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: '10/11/2026' })).not.toBeInTheDocument()
  })

  it('files in unknown slots appear under "Outros arquivos"', () => {
    byCategory.radiograph = [doc('2', '2026-10-05', 'facial_profile', 'radiograph')]
    render(<DocumentsTab patientId="5" />)
    fireEvent.click(screen.getByRole('tab', { name: 'Radiografias' }))
    expect(screen.getByRole('heading', { name: 'Outros arquivos' })).toBeInTheDocument()
  })

  it('Apagar asks for confirmation and then deletes', () => {
    const d = doc('1', '2026-11-10')
    byCategory.photograph = [d]
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    render(<DocumentsTab patientId="5" />)
    fireEvent.click(screen.getByRole('button', { name: 'Apagar' }))
    expect(deleteMutate).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Apagar' }))
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(deleteMutate).toHaveBeenCalledWith(d)
  })

  it('Editar changes slot and date', () => {
    byCategory.photograph = [doc('1', '2026-11-10')]
    render(<DocumentsTab patientId="5" />)
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }))
    fireEvent.change(screen.getByLabelText('Posição'), {
      target: { value: 'facial_frontal' },
    })
    fireEvent.change(screen.getByLabelText('Data'), {
      target: { value: '2026-11-11' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(updateMutate).toHaveBeenCalledWith({
      id: '1',
      slot: 'facial_frontal',
      takenOn: '2026-11-11',
    })
  })

  it('renders a thumbnail for image URLs and a link otherwise', () => {
    byCategory.photograph = [
      doc('1', '2026-11-10', 'facial_profile', 'photograph', 'https://x/a.png?alt=media&token=t'),
      doc('2', '2026-11-10', 'facial_frontal', 'photograph', 'https://x/a.pdf?alt=media'),
    ]
    const { container } = render(<DocumentsTab patientId="5" />)
    expect(container.querySelectorAll('img')).toHaveLength(1)
    const square = screen.getByText('Facial frontal').closest('section') as HTMLElement
    expect(within(square).getByRole('link', { name: 'Abrir' })).toBeInTheDocument()
  })
})

describe('isImageUrl', () => {
  it('ignores the query string and is case-insensitive', () => {
    expect(isImageUrl('https://firebasestorage.googleapis.com/v0/b/x/o/p%2Fa.JPG?alt=media&token=abc.pdf')).toBe(true)
    expect(isImageUrl('https://x/o/a.pdf?alt=media&token=a.png')).toBe(false)
  })
})

describe('recipients', () => {
  it('shows the date shipments and keeps them across sub-tabs', () => {
    byCategory.photograph = [doc('1', '2026-11-10')]
    byCategory.radiograph = [doc('2', '2026-11-10', 'panoramic', 'radiograph')]
    shipments = [shipment('1', '2026-11-10', 'Dra. Bia'), shipment('2', '2026-11-20', 'Dr. Outro')]
    render(<DocumentsTab patientId="5" />)
    expect(screen.getByText('Dra. Bia · Clínica A')).toBeInTheDocument()
    expect(screen.queryByText('Dr. Outro · Clínica A')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Radiografias' }))
    expect(screen.getByText('Dra. Bia · Clínica A')).toBeInTheDocument()
  })

  it('hides the row in a read-only category with no files', () => {
    render(<DocumentsTab patientId="5" />)
    fireEvent.click(screen.getByRole('tab', { name: 'Relatórios' }))
    expect(screen.queryByText('Enviar a cirurgião dentista')).not.toBeInTheDocument()
  })

  it('a new date proposes the requesting dentist as pending and creates nothing before the upload', () => {
    render(<DocumentsTab patientId="5" />)
    expect(screen.getByText('Dra. Bia')).toBeInTheDocument()
    expect(screen.getByText('pendente')).toBeInTheDocument()
    expect(createShipment).not.toHaveBeenCalled()
  })

  it('after a successful upload creates a shipment for each pending recipient', async () => {
    render(<DocumentsTab patientId="5" />)
    fireEvent.change(screen.getByLabelText('Nova data'), { target: { value: '2026-11-15' } })
    fireEvent.change(screen.getByLabelText('Facial perfil'), {
      target: { files: [new File(['a'], 'a.png')] },
    })
    await waitFor(() => expect(createShipment).toHaveBeenCalledTimes(1))
    expect(createShipment).toHaveBeenCalledWith({
      takenOn: '2026-11-15',
      recipientId: '9',
      clinicId: undefined,
    })
  })

  it('does not create shipments when the upload fails', async () => {
    upload.mockResolvedValue(false)
    render(<DocumentsTab patientId="5" />)
    fireEvent.change(screen.getByLabelText('Facial perfil'), {
      target: { files: [new File(['a'], 'a.png')] },
    })
    await waitFor(() => expect(upload).toHaveBeenCalled())
    await flushUpload()
    expect(createShipment).not.toHaveBeenCalled()
  })

  it('a removed pending recipient is not created', async () => {
    render(<DocumentsTab patientId="5" />)
    fireEvent.click(screen.getByRole('button', { name: 'Remover destinatário Dra. Bia' }))
    fireEvent.change(screen.getByLabelText('Facial perfil'), {
      target: { files: [new File(['a'], 'a.png')] },
    })
    await waitFor(() => expect(upload).toHaveBeenCalled())
    await flushUpload()
    expect(createShipment).not.toHaveBeenCalled()
  })

  it('does not show or create a pending recipient the date already ships to', async () => {
    shipments = [shipment('9', '2026-11-15', 'Dra. Bia')]
    shipments = [{ ...(shipments[0] as object), recipient: { id: '9', name: 'Dra. Bia', email: 'bia@x.com' } }]
    byCategory.photograph = [doc('1', '2026-11-15')]
    render(<DocumentsTab patientId="5" />)
    fireEvent.click(screen.getByRole('button', { name: 'Incluir novas fotografias' }))
    fireEvent.change(screen.getByLabelText('Nova data'), { target: { value: '2026-11-15' } })
    expect(screen.queryByText('pendente')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Facial perfil'), {
      target: { files: [new File(['a'], 'a.png')] },
    })
    await waitFor(() => expect(upload).toHaveBeenCalled())
    await flushUpload()
    expect(createShipment).not.toHaveBeenCalled()
  })
})
