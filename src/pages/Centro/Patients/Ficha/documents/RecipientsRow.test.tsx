import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import RecipientsRow from './RecipientsRow'
import {
  useCreateDocumentShipmentMutation,
  useDeleteDocumentShipmentMutation,
} from '@/shared/api/DocumentShipments'
import { useOrthodontistsQuery } from '@/shared/api/Users/useOrthodontistsQuery'
import { useUserClinicsQuery } from '@/shared/api/Users/useUserClinicsQuery'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/shared/api/DocumentShipments')
vi.mock('@/shared/api/Users/useOrthodontistsQuery')
vi.mock('@/shared/api/Users/useUserClinicsQuery')

const createMutate = vi.fn()
const deleteMutate = vi.fn()
const onAddPending = vi.fn()
const onRemovePending = vi.fn()

const shipment = (id: string, name: string, clinic: string) => ({
  id,
  takenOn: '2026-01-02',
  recipient: { id: `r${id}`, name, email: `${name}@x.com` },
  clinic: { id: 'c', name: clinic },
  targetPatientId: '1',
  createdAt: '',
})

const dentists = [
  { id: 9, name: 'Dra. Bia', email: 'bia@x.com' },
  { id: 10, name: 'Dr. Caio', email: 'caio@x.com' },
]

function renderRow(props: Partial<React.ComponentProps<typeof RecipientsRow>> = {}) {
  return render(
    <RecipientsRow
      patientId="5"
      date="2026-01-02"
      shipments={[]}
      pending={[]}
      creating={false}
      onAddPending={onAddPending}
      onRemovePending={onRemovePending}
      {...props}
    />,
  )
}

async function pickDentist(name: string) {
  fireEvent.click(screen.getByRole('button', { name: 'Adicionar dentista' }))
  fireEvent.focus(screen.getByLabelText(/Cirurgião dentista/))
  fireEvent.click(await screen.findByRole("button", { name }))
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(useCreateDocumentShipmentMutation).mockReturnValue({ mutateAsync: createMutate } as never)
  vi.mocked(useDeleteDocumentShipmentMutation).mockReturnValue({ mutate: deleteMutate } as never)
  vi.mocked(useOrthodontistsQuery).mockReturnValue({ data: dentists, isLoading: false } as never)
  vi.mocked(useUserClinicsQuery).mockReturnValue({ data: [] } as never)
  createMutate.mockResolvedValue({})
})

describe('RecipientsRow', () => {
  it('shows one chip per shipment with "Nome · Clínica"', () => {
    renderRow({ shipments: [shipment('1', 'Dra. Bia', 'Clínica A'), shipment('2', 'Dr. Caio', 'Clínica B')] })
    expect(screen.getByText('Enviar a cirurgião dentista')).toBeInTheDocument()
    expect(screen.getByText('Dra. Bia · Clínica A')).toBeInTheDocument()
    expect(screen.getByText('Dr. Caio · Clínica B')).toBeInTheDocument()
  })

  it('confirms before deleting a shipment', () => {
    renderRow({ shipments: [shipment('1', 'Dra. Bia', 'Clínica A')] })
    fireEvent.click(screen.getByRole('button', { name: 'Remover destinatário Dra. Bia' }))
    expect(screen.getByText(/Remover Dra\. Bia desta data\? O que já foi enviado continua com o dentista\./)).toBeInTheDocument()
    expect(deleteMutate).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Remover' }))
    expect(deleteMutate).toHaveBeenCalledWith('1')
  })

  it('with several clinics asks for the clinic and sends clinicId', async () => {
    vi.mocked(useUserClinicsQuery).mockReturnValue({
      data: [
        { id: '3', name: 'Pessoal', personal: true },
        { id: '4', name: 'Clínica Y', personal: false },
      ],
    } as never)
    renderRow()
    await pickDentist('Dra. Bia')
    fireEvent.change(screen.getByLabelText('Clínica'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(createMutate).toHaveBeenCalledWith({ takenOn: '2026-01-02', recipientId: '9', clinicId: '4' })
  })

  it('with a single clinic shows no clinic select and omits clinicId', async () => {
    vi.mocked(useUserClinicsQuery).mockReturnValue({ data: [{ id: '3', name: 'Pessoal', personal: true }] } as never)
    renderRow()
    await pickDentist('Dra. Bia')
    expect(screen.queryByLabelText('Clínica')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(createMutate).toHaveBeenCalledWith({ takenOn: '2026-01-02', recipientId: '9', clinicId: undefined })
  })

  it('on a new date adds locally instead of creating, and shows pending chips', async () => {
    renderRow({
      creating: true,
      pending: [{ recipient: { id: '10', name: 'Dr. Caio', email: 'caio@x.com' } }],
    })
    expect(screen.getByText('Dr. Caio · clínica atual do paciente')).toBeInTheDocument()
    expect(screen.getByText('pendente')).toBeInTheDocument()
    expect(screen.getByText('Será enviado ao salvar o primeiro arquivo')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remover destinatário Dr. Caio' }))
    expect(onRemovePending).toHaveBeenCalledWith(0)
    await pickDentist('Dra. Bia')
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(onAddPending).toHaveBeenCalledWith({ recipient: dentists[0], clinicId: undefined, clinicName: undefined })
    expect(createMutate).not.toHaveBeenCalled()
  })

  it('pending chips show the chosen clinic, or "clínica atual do paciente" without one', () => {
    renderRow({
      creating: true,
      pending: [
        { recipient: { id: '10', name: 'Dr. Caio' } },
        { recipient: { id: '9', name: 'Dra. Bia' }, clinicId: '4', clinicName: 'Clínica Y' },
      ],
    })
    expect(screen.getByText('Dr. Caio · clínica atual do paciente')).toBeInTheDocument()
    expect(screen.getByText('Dra. Bia · Clínica Y')).toBeInTheDocument()
  })

  it('on a new date, a chosen clinic goes to the pending entry with its name', async () => {
    vi.mocked(useUserClinicsQuery).mockReturnValue({
      data: [
        { id: '3', name: 'Pessoal', personal: true },
        { id: '4', name: 'Clínica Y', personal: false },
      ],
    } as never)
    renderRow({ creating: true })
    await pickDentist('Dra. Bia')
    fireEvent.change(screen.getByLabelText('Clínica'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(onAddPending).toHaveBeenCalledWith({ recipient: dentists[0], clinicId: '4', clinicName: 'Clínica Y' })
  })
})
