import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router'
import CenterPatientRecordPage from './index'
import {
  useCenterClinicQuery,
  useCenterPatientQuery,
  useUpdateCenterPatientMutation,
} from '@/shared/api/CenterPatients'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/shared/api/CenterPatients')
vi.mock('./documents/DocumentsTab', () => ({
  default: ({ patientId, jump }: { patientId: string; jump?: { date: string } }) => (
    <div>
      documents:{patientId}:{jump?.date ?? 'none'}
    </div>
  ),
}))
vi.mock('../CenterPatientForm', () => ({
  default: ({ submitLabel }: { submitLabel: string }) => (
    <div>
      form:{submitLabel}
      <input aria-label="campo" />
    </div>
  ),
}))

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

function renderPage(search = '') {
  render(
    <MemoryRouter initialEntries={[`/centro/pacientes/5${search}`]}>
      <Routes>
        <Route path="/centro/pacientes/:id" element={<CenterPatientRecordPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  mockedClinic.mockReturnValue({
    data: { id: '9' },
    isLoading: false,
  } as never)
  mockedPatient.mockReturnValue({
    data: PATIENT,
    isLoading: false,
    isError: false,
  } as never)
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

  it('shows anamnesis disabled with "Em breve", documentation clickable, no reports/laudos tabs', () => {
    renderPage()
    expect(screen.getByRole('tab', { name: /Ficha clínica\/anamnese/ })).toBeDisabled()
    expect(screen.getByRole('tab', { name: 'Documentação' })).toBeEnabled()
    expect(screen.getAllByText('Em breve')).toHaveLength(1)
    expect(screen.queryByRole('tab', { name: 'Relatórios' })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Laudos' })).not.toBeInTheDocument()
  })

  it('clicking Documentação shows the documents tab', () => {
    renderPage()
    fireEvent.click(screen.getByRole('tab', { name: 'Documentação' }))
    expect(screen.getByText('documents:5:none')).toBeInTheDocument()
    expect(screen.getByText('form:Salvar')).not.toBeVisible()
    expect(screen.getByRole('tab', { name: 'Documentação' })).toHaveAttribute('aria-selected', 'true')
  })

  it('opens Documentação on the date given by ?data=', () => {
    renderPage('?data=2026-11-20')
    expect(screen.getByText('documents:5:2026-11-20')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Documentação' })).toHaveAttribute('aria-selected', 'true')
  })

  it('follows ?data= changing while the record is mounted, then drops it from the URL', () => {
    function Go({ to }: { to: string }) {
      const navigate = useNavigate()
      return <button onClick={() => navigate(to)}>go</button>
    }
    render(
      <MemoryRouter initialEntries={['/centro/pacientes/5?data=2026-11-10']}>
        <Go to="/centro/pacientes/5?data=2026-11-20" />
        <Routes>
          <Route path="/centro/pacientes/:id" element={<CenterPatientRecordPage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByText('documents:5:2026-11-10')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Dados paciente' }))
    fireEvent.click(screen.getByText('go'))
    expect(screen.getByText('documents:5:2026-11-20')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Documentação' })).toHaveAttribute('aria-selected', 'true')
  })

  it('tabs are ordered data, anamnesis, documentation', () => {
    renderPage()
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Dados paciente',
      'Ficha clínica/anamneseEm breve',
      'Documentação',
    ])
  })

  it('keeps unsaved form edits when switching to Documentação and back', () => {
    renderPage()
    fireEvent.change(screen.getByLabelText('campo'), {
      target: { value: 'abc' },
    })
    fireEvent.click(screen.getByRole('tab', { name: 'Documentação' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Dados paciente' }))
    expect(screen.getByLabelText('campo')).toHaveValue('abc')
  })

  it('omits the last-edit line when there is no editor', () => {
    mockedPatient.mockReturnValue({
      data: { ...PATIENT, personUpdatedBy: null, personUpdatedAt: null },
      isLoading: false,
      isError: false,
    } as never)
    renderPage()
    expect(screen.queryByText(/Última alteração/)).not.toBeInTheDocument()
  })

  it('shows the no-clinic message when the account has no clinic', () => {
    mockedClinic.mockReturnValue({ data: null, isLoading: false } as never)
    renderPage()
    expect(screen.getByText('Conta sem clínica, fale com o suporte')).toBeInTheDocument()
  })

  it('shows the error state', () => {
    mockedPatient.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
    } as never)
    renderPage()
    expect(screen.getByText('Não foi possível carregar o paciente.')).toBeInTheDocument()
  })
})
