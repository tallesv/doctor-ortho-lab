import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import CenterPatientsPage from './index'
import { useCenterClinicQuery, useCenterPatientsQuery } from '@/shared/api/CenterPatients'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/shared/api/CenterPatients')

const mockedClinic = vi.mocked(useCenterClinicQuery)
const mockedPatients = vi.mocked(useCenterPatientsQuery)

const PATIENT = {
  id: '5',
  name: 'Maria Silva',
  cpf: '52998224725',
  age: 14,
  patientPhones: [{ id: '1', number: '(11) 99999-0000', label: 'celular' }, { id: '2', number: '(11) 3333-0000', label: null }],
  requestingDentist: { id: '7', name: 'Dra. Ana Souza' },
  registrationNumber: 'REG-1',
}

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/centro/pacientes']}>
      <Routes>
        <Route path="/centro/pacientes" element={<CenterPatientsPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  mockedClinic.mockReturnValue({ data: { id: '9' }, isLoading: false } as never)
  mockedPatients.mockReturnValue({ data: [PATIENT], isLoading: false, isError: false } as never)
})

describe('CenterPatientsPage', () => {
  it('renders the patient rows with formatted CPF and first phone', () => {
    renderPage()
    expect(screen.getByText('Maria Silva')).toBeInTheDocument()
    expect(screen.getByText('529.982.247-25')).toBeInTheDocument()
    expect(screen.getByText('(11) 99999-0000')).toBeInTheDocument()
    expect(screen.queryByText('(11) 3333-0000')).not.toBeInTheDocument()
    expect(screen.getByText('Dra. Ana Souza')).toBeInTheDocument()
    expect(screen.getByText('REG-1')).toBeInTheDocument()
    expect(mockedPatients).toHaveBeenCalledWith('9', '')
  })

  it('debounces the search and passes it as q', async () => {
    renderPage()
    await userEvent.type(screen.getByRole('searchbox'), 'maria')
    await waitFor(() => expect(mockedPatients).toHaveBeenLastCalledWith('9', 'maria'))
    expect(mockedPatients).not.toHaveBeenCalledWith('9', 'mar')
  })

  it('navigates to the record when a row is clicked', async () => {
    renderPage()
    await userEvent.click(screen.getByRole('link', { name: 'Maria Silva' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/centro/pacientes/5')
  })

  it('navigates to the registration page from the button', async () => {
    renderPage()
    await userEvent.click(screen.getByRole('link', { name: 'Cadastrar novo paciente' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/centro/pacientes/novo')
  })

  it('shows the empty and error states', () => {
    mockedPatients.mockReturnValue({ data: [], isLoading: false, isError: false } as never)
    renderPage()
    expect(screen.getByText('Nenhum paciente encontrado.')).toBeInTheDocument()
  })

  it('shows the error state', () => {
    mockedPatients.mockReturnValue({ data: undefined, isLoading: false, isError: true } as never)
    renderPage()
    expect(screen.getByText('Não foi possível carregar os pacientes.')).toBeInTheDocument()
  })

  it('shows the no-clinic message when the account has no clinic', () => {
    mockedClinic.mockReturnValue({ data: null, isLoading: false } as never)
    renderPage()
    expect(screen.getByText('Conta sem clínica, fale com o suporte')).toBeInTheDocument()
    expect(screen.queryByText('Maria Silva')).not.toBeInTheDocument()
  })
})
