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

  async function fillValidForm() {
    await userEvent.click(screen.getByLabelText(/^Cirurgião dentista \*/))
    await userEvent.click(await screen.findByRole('button', { name: 'Dra. Ana Souza' }))
    await userEvent.type(screen.getByLabelText(/^Ordem de serviço/), 'OS-1')
    await userEvent.type(screen.getByLabelText(/^Nome \*/), 'Maria Silva')
    await userEvent.type(screen.getByLabelText(/^Nascimento \*/), '2000-01-02')
    await userEvent.type(screen.getByLabelText(/^CPF \*/), VALID_CPF)
    await userEvent.selectOptions(screen.getByLabelText(/^Sexo \*/), 'Feminino')
    await userEvent.type(screen.getByLabelText(/^Endereço \*/), 'Rua A, 1')
    await userEvent.type(screen.getByLabelText(/^E-mail \*/), 'maria@x.com')
    await userEvent.type(screen.getByLabelText('Número'), '11999990000')
  }

  it('submits with the mother marked "Não informado", sending her fields as null', async () => {
    mockedLookup.mockResolvedValue(null)
    const onSubmit = renderForm()
    await fillValidForm()
    const mother = screen.getByRole('group', { name: 'Mãe' })
    await userEvent.type(screen.getByLabelText('Nome da mãe'), 'Joana')
    await userEvent.click(mother.querySelector('input[name="mother.notInformed"]')!)
    await userEvent.click(screen.getByRole('button', { name: 'Cadastrar' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      mother_name: null,
      mother_phone: null,
      mother_email: null,
      mother_cpf: null,
      responsible: null,
    })
  })

  it('keeps the CPF the user typed after the lookup fills the form, without looking it up twice', async () => {
    mockedLookup.mockResolvedValue({ ...lookupPerson([]), cpf: '52998224725' })
    renderForm()
    const cpf = screen.getByLabelText(/^CPF \*/)
    await userEvent.type(cpf, VALID_CPF)
    await userEvent.tab()
    await waitFor(() => expect(screen.getByLabelText(/^Nome \*/)).toHaveValue('Maria Existente'))
    expect(cpf).toHaveValue(VALID_CPF)
    await userEvent.click(cpf)
    await userEvent.tab()
    expect(mockedLookup).toHaveBeenCalledTimes(1)
  })

  it('shows the responsible error when the responsible parent is "Não informado"', async () => {
    mockedLookup.mockResolvedValue(null)
    const onSubmit = vi.fn()
    render(
      <MemoryRouter>
        <CenterPatientForm
          defaultValues={{
            ...emptyCenterPatientFormValues,
            requestingDentistId: '7',
            registrationNumber: 'OS-1',
            name: 'Maria Silva',
            birthdate: '2000-01-02',
            cpf: VALID_CPF,
            gender: 'Feminino',
            address: 'Rua A, 1',
            email: 'maria@x.com',
            phones: [{ number: '11999990000', label: 'celular' }],
            mother: { ...emptyCenterPatientFormValues.mother, notInformed: true },
            responsible: 'mother',
          }}
          submitLabel="Cadastrar"
          onSubmit={onSubmit}
        />
      </MemoryRouter>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Cadastrar' }))
    expect(await screen.findByText('O responsável não pode estar como "Não informado"')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })
})
