import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import NewCenterPatientPage from './index'
import { useCenterClinicQuery, useCreateCenterPatientMutation } from '@/shared/api/CenterPatients'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/shared/api/CenterPatients')
vi.mock('../CenterPatientForm', () => ({
  default: ({
    onSubmit,
    submitLabel,
    clinicId,
  }: {
    onSubmit: (i: unknown) => Promise<unknown>
    submitLabel: string
    clinicId?: string
  }) => (
    <button data-clinic={clinicId} onClick={() => void onSubmit({ name: 'Maria' })}>
      {submitLabel}
    </button>
  ),
}))

const mockedClinic = vi.mocked(useCenterClinicQuery)
const mockedCreate = vi.mocked(useCreateCenterPatientMutation)

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/centro/pacientes/novo']}>
      <Routes>
        <Route path="/centro/pacientes/novo" element={<NewCenterPatientPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  mockedClinic.mockReturnValue({ data: { id: '9' }, isLoading: false } as never)
})

describe('NewCenterPatientPage', () => {
  it('creates the patient in the clinic and navigates to the new record', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({ id: '42' })
    mockedCreate.mockReturnValue({ mutateAsync } as never)
    renderPage()
    // the CPF lookup is scoped to the center clinic
    expect(screen.getByRole('button', { name: 'Cadastrar' })).toHaveAttribute('data-clinic', '9')
    await userEvent.click(screen.getByRole('button', { name: 'Cadastrar' }))
    expect(mockedCreate).toHaveBeenCalledWith('9')
    expect(mutateAsync).toHaveBeenCalledWith({ name: 'Maria' })
    expect(await screen.findByText('/centro/pacientes/42')).toBeInTheDocument()
  })

  it('shows the no-clinic message when the account has no clinic', () => {
    mockedClinic.mockReturnValue({ data: null, isLoading: false } as never)
    mockedCreate.mockReturnValue({ mutateAsync: vi.fn() } as never)
    renderPage()
    expect(screen.getByText('Conta sem clínica, fale com o suporte')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cadastrar' })).not.toBeInTheDocument()
  })
})
