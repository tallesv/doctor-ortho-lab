import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import CenterPatientForm from './CenterPatientForm'
import { emptyCenterPatientFormValues } from './patientFormValues'
import { lookupPersonByCpf } from '@/shared/api/CenterPatients'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null }, storage: {} }))
vi.mock('@/hooks/auth', () => ({ useAuth: () => ({ user: { uid: 'center-uid' } }) }))
vi.mock('@/shared/api/Users/useOrthodontistsQuery', () => ({
  useOrthodontistsQuery: () => ({
    data: [{ id: '7', name: 'Dra. Ana Souza', email: 'ana@x.com', firebaseId: 'f1', userType: 'dentist' }],
    isLoading: false,
  }),
}))
vi.mock('@/shared/api/CenterPatients', () => ({ lookupPersonByCpf: vi.fn() }))

const mockedLookup = vi.mocked(lookupPersonByCpf)
const VALID_CPF = '529.982.247-25'

function renderForm(onSubmit = vi.fn()) {
  render(
    <MemoryRouter>
      <CenterPatientForm
        defaultValues={emptyCenterPatientFormValues}
        submitLabel="Cadastrar"
        onSubmit={onSubmit}
      />
    </MemoryRouter>,
  )
  return onSubmit
}

const lookupPerson = (patientIdsInMyClinics: number[]) => ({
  id: '3',
  name: 'Maria Existente',
  socialName: null,
  birthdate: '2000-01-02',
  age: 26,
  cpf: VALID_CPF,
  rg: null,
  gender: 'Feminino',
  email: 'maria@x.com',
  address: 'Rua A',
  indicatedBy: null,
  profession: null,
  maritalStatus: null,
  education: null,
  motherName: null,
  motherProfession: null,
  motherPhone: null,
  motherEmail: null,
  motherCpf: null,
  fatherName: null,
  fatherProfession: null,
  fatherPhone: null,
  fatherEmail: null,
  fatherCpf: null,
  responsible: null,
  patientPhones: [{ id: '1', number: '11999990000', label: 'celular' }],
  updatedAt: null,
  updatedBy: null,
  patientIdsInMyClinics,
})

beforeEach(() => {
  vi.clearAllMocks()
})

describe('CenterPatientForm', () => {
  it('renders the required labels', () => {
    renderForm()
    for (const label of [
      /^Cirurgião dentista \*/,
      /^Ordem de serviço \/ Número \/ Registro \*/,
      /^Nome \*/,
      /^Nascimento \*/,
      /^CPF \*/,
      /^Sexo \*/,
      /^Endereço \*/,
      /^E-mail \*/,
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument()
    }
    expect(screen.getByText('Telefones *')).toBeInTheDocument()
  })

  it('shows errors and does not submit when empty', async () => {
    const onSubmit = renderForm()
    await userEvent.click(screen.getByRole('button', { name: 'Cadastrar' }))
    expect((await screen.findAllByText('Campo obrigatório')).length).toBeGreaterThan(3)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('disables the mother fields when "Não informado" is checked', async () => {
    renderForm()
    const mother = screen.getByRole('group', { name: 'Mãe' })
    const name = screen.getByLabelText('Nome da mãe')
    expect(name).toBeEnabled()
    await userEvent.type(name, 'Joana')
    await userEvent.click(mother.querySelector('input[name="mother.notInformed"]')!)
    expect(name).toBeDisabled()
    expect(name).toHaveValue('')
  })

  it('makes the responsible exclusive between father and mother', async () => {
    renderForm()
    const father = screen.getByRole('group', { name: 'Pai' })
    const mother = screen.getByRole('group', { name: 'Mãe' })
    const motherBox = mother.querySelector<HTMLInputElement>('input[data-responsible]')!
    const fatherBox = father.querySelector<HTMLInputElement>('input[data-responsible]')!
    await userEvent.click(motherBox)
    expect(motherBox).toBeChecked()
    await userEvent.click(fatherBox)
    expect(fatherBox).toBeChecked()
    expect(motherBox).not.toBeChecked()
  })

  it('fills the form and shows the banner when the CPF is already registered', async () => {
    mockedLookup.mockResolvedValue(lookupPerson([]))
    renderForm()
    await userEvent.type(screen.getByLabelText(/^CPF \*/), VALID_CPF)
    await userEvent.tab()
    expect(await screen.findByText('Paciente já cadastrado. Os dados foram preenchidos.')).toBeInTheDocument()
    expect(mockedLookup).toHaveBeenCalledWith(VALID_CPF, 'center-uid')
    await waitFor(() => expect(screen.getByLabelText(/^Nome \*/)).toHaveValue('Maria Existente'))
    expect(screen.getByRole('button', { name: 'Cadastrar' })).toBeEnabled()
  })

  it('links to the existing record and disables saving when the patient is already in my clinics', async () => {
    mockedLookup.mockResolvedValue(lookupPerson([42]))
    renderForm()
    await userEvent.type(screen.getByLabelText(/^CPF \*/), VALID_CPF)
    await userEvent.tab()
    const link = await screen.findByRole('link', { name: 'Abrir ficha' })
    expect(link).toHaveAttribute('href', '/centro/pacientes/42')
    expect(screen.getByRole('button', { name: 'Cadastrar' })).toBeDisabled()
  })
})
