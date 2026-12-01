import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import CenterPatientRecordPage from './index'
import { useCenterClinicQuery, useCenterPatientQuery, useUpdateCenterPatientMutation } from '@/shared/api/CenterPatients'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/shared/api/CenterPatients')
vi.mock('../CenterPatientForm', () => ({ default: ({ submitLabel }: { submitLabel: string }) => <div>form:{submitLabel}</div> }))

const mockedClinic = vi.mocked(useCenterClinicQuery)
const mockedPatient = vi.mocked(useCenterPatientQuery)
const mockedUpdate = vi.mocked(useUpdateCenterPatientMutation)

const PATIENT = {
  id: '5',
  name: 'Maria Silva',
  age: 14,
  cpf: '52998224725',
  personUpdatedAt: '2026-11-30T15:00:00Z',
  personUpdatedBy: { id: '1', name: 'ADM' },
  patientPhones: [],
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/centro/pacientes/5']}>
      <Routes>
        <Route path="/centro/pacientes/:id" element={<CenterPatientRecordPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  mockedClinic.mockReturnValue({ data: { id: '9' }, isLoading: false } as never)
  mockedPatient.mockReturnValue({ data: PATIENT, isLoading: false, isError: false } as never)
  mockedUpdate.mockReturnValue({ mutateAsync: vi.fn() } as never)
})

describe('CenterPatientRecordPage', () => {
  it('shows name, age, last edit and the data form', () => {
    renderPage()
    expect(mockedPatient).toHaveBeenCalledWith('5')
    expect(mockedUpdate).toHaveBeenCalledWith('5')
    expect(screen.getByRole('heading', { name: /Maria Silva/ })).toHaveTextContent('14 anos')
    expect(screen.getByText(/Última alteração por ADM em 30\/11\/2026/)).toBeInTheDocument()
    expect(screen.getByText('form:Salvar')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Dados paciente' })).toHaveAttribute('aria-selected', 'true')
  })

  it('shows the other tabs disabled with "Em breve"', () => {
    renderPage()
    for (const name of ['Ficha clínica/anamnese', 'Documentação', 'Relatórios', 'Laudos']) {
      expect(screen.getByRole('tab', { name: new RegExp(name) })).toBeDisabled()
    }
    expect(screen.getAllByText('Em breve')).toHaveLength(4)
  })

  it('omits the last-edit line when there is no editor', () => {
    mockedPatient.mockReturnValue({ data: { ...PATIENT, personUpdatedBy: null, personUpdatedAt: null }, isLoading: false, isError: false } as never)
    renderPage()
    expect(screen.queryByText(/Última alteração/)).not.toBeInTheDocument()
  })

  it('shows the no-clinic message when the account has no clinic', () => {
    mockedClinic.mockReturnValue({ data: null, isLoading: false } as never)
    renderPage()
    expect(screen.getByText('Conta sem clínica, fale com o suporte')).toBeInTheDocument()
  })

  it('shows the error state', () => {
    mockedPatient.mockReturnValue({ data: undefined, isLoading: false, isError: true } as never)
    renderPage()
    expect(screen.getByText('Não foi possível carregar o paciente.')).toBeInTheDocument()
  })
})
