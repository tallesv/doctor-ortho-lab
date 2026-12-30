import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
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
    data: [
      { id: '7', name: 'Dra. Ana Souza', email: 'ana@x.com', firebaseId: 'f1', userType: 'dentist' },
      { id: '8', name: 'Dr. Beto Lima', email: 'beto@x.com', firebaseId: 'f2', userType: 'dentist' },
    ],
    isLoading: false,
  }),
}))
vi.mock('@/shared/api/CenterPatients', () => ({ lookupPersonByCpf: vi.fn() }))
let clinicsByDentist: Record<string, { id: string; name: string; personal: boolean }[]> = {}
vi.mock('@/shared/api/Users/useUserClinicsQuery', () => ({
  useUserClinicsQuery: (id?: string) => ({ data: id ? clinicsByDentist[id] : undefined }),
}))
const TWO_CLINICS = [
  { id: '11', name: 'Pessoal Ana', personal: true },
  { id: '12', name: 'Clínica Sorriso', personal: false },
]

const mockedLookup = vi.mocked(lookupPersonByCpf)
const VALID_CPF = '529.982.247-25'

// the lookup needs the date of birth too: most tests start with it filled
const BIRTHDATE = '2000-01-02'

function renderForm(onSubmit = vi.fn(), { birthdate = BIRTHDATE } = {}) {
  render(
    <MemoryRouter>
      <CenterPatientForm
        clinicId="9"
        defaultValues={{ ...emptyCenterPatientFormValues, birthdate }}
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
  clinicsByDentist = {}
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
    expect(mockedLookup).toHaveBeenCalledWith(VALID_CPF, BIRTHDATE, 'center-uid', '9')
    await waitFor(() => expect(screen.getByLabelText(/^Nome \*/)).toHaveValue('Maria Existente'))
    expect(screen.getByRole('button', { name: 'Cadastrar' })).toBeEnabled()
  })

  it('does not look up the CPF without a full date of birth', async () => {
    mockedLookup.mockResolvedValue(lookupPerson([]))
    renderForm(vi.fn(), { birthdate: '' })
    await userEvent.type(screen.getByLabelText(/^CPF \*/), VALID_CPF)
    await userEvent.tab()
    expect(mockedLookup).not.toHaveBeenCalled()
  })

  it('looks up when the date of birth is filled after the CPF', async () => {
    mockedLookup.mockResolvedValue(lookupPerson([]))
    renderForm(vi.fn(), { birthdate: '' })
    await userEvent.type(screen.getByLabelText(/^CPF \*/), VALID_CPF)
    await userEvent.tab()
    expect(mockedLookup).not.toHaveBeenCalled()

    await userEvent.type(screen.getByLabelText(/^Nascimento \*/), BIRTHDATE)
    await userEvent.tab()
    expect(await screen.findByText('Paciente já cadastrado. Os dados foram preenchidos.')).toBeInTheDocument()
    expect(mockedLookup).toHaveBeenCalledWith(VALID_CPF, BIRTHDATE, 'center-uid', '9')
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
    await userEvent.clear(screen.getByLabelText(/^Nascimento \*/))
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
  const LOCKED_HINT = 'Dados já cadastrados ficam bloqueados — para alterar, edite na ficha depois de salvar.'

  async function lookUp() {
    await userEvent.type(screen.getByLabelText(/^CPF \*/), VALID_CPF)
    await userEvent.tab()
    await screen.findByText(LOCKED_HINT)
  }

  it('locks the fields the found person already has and keeps the blank ones editable', async () => {
    mockedLookup.mockResolvedValue(lookupPerson([]))
    renderForm()
    await userEvent.type(screen.getByLabelText('Nome social'), 'Mari')
    await userEvent.type(screen.getByLabelText('Indicado por'), 'Dr. Indicação')
    await lookUp()

    const name = screen.getByLabelText(/^Nome \*/)
    expect(name).toHaveValue('Maria Existente')
    expect(name).toHaveAttribute('readonly')
    expect(screen.getByLabelText(/^E-mail \*/)).toHaveAttribute('readonly')
    expect(screen.getByLabelText(/^Sexo \*/)).toBeDisabled()
    // blank on the person: still editable, and what was typed survives the lookup
    expect(screen.getByLabelText('Nome social')).toHaveValue('Mari')
    expect(screen.getByLabelText('Nome social')).not.toHaveAttribute('readonly')
    expect(screen.getByLabelText('Indicado por')).toHaveValue('Dr. Indicação')
    expect(screen.getByLabelText('Profissão')).not.toHaveAttribute('readonly')
    expect(screen.getByLabelText('Nome da mãe')).not.toHaveAttribute('readonly')

    // the person's phone is read-only and cannot be removed; new ones can be added
    const phone = screen.getByLabelText('Número')
    expect(phone).toHaveValue('11999990000')
    expect(phone).toHaveAttribute('readonly')
    expect(screen.getByRole('button', { name: 'Remover telefone 1' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar telefone' }))
    const added = screen.getAllByLabelText('Número')[1]
    expect(added).not.toHaveAttribute('readonly')
    expect(screen.getByRole('button', { name: 'Remover telefone 2' })).toBeEnabled()
  })

  it('unlocks everything when the CPF changes', async () => {
    mockedLookup.mockResolvedValue(lookupPerson([]))
    renderForm()
    await lookUp()
    const cpf = screen.getByLabelText(/^CPF \*/)
    await userEvent.clear(cpf)
    await userEvent.type(cpf, '111.444.777-35')

    expect(screen.queryByText(LOCKED_HINT)).not.toBeInTheDocument()
    expect(screen.getByLabelText(/^Nome \*/)).not.toHaveAttribute('readonly')
    expect(screen.getByLabelText(/^Sexo \*/)).toBeEnabled()
    expect(screen.getByLabelText('Número')).not.toHaveAttribute('readonly')
  })

  it("puts back what was in the form before the lookup when the CPF changes", async () => {
    mockedLookup.mockResolvedValue(lookupPerson([]))
    renderForm()
    await userEvent.type(screen.getByLabelText('Nome social'), 'Mari')
    await lookUp()
    const cpf = screen.getByLabelText(/^CPF \*/)
    await userEvent.clear(cpf)
    await userEvent.type(cpf, '111.444.777-35')

    // nothing of the person found by the old CPF stays in the form
    expect(screen.getByLabelText(/^Nome \*/)).toHaveValue('')
    expect(screen.getByLabelText(/^E-mail \*/)).toHaveValue('')
    expect(screen.getByLabelText(/^Endereço \*/)).toHaveValue('')
    expect(screen.getByLabelText(/^Sexo \*/)).toHaveValue('')
    expect(screen.getAllByLabelText('Número')).toHaveLength(1)
    expect(screen.getByLabelText('Número')).toHaveValue('')
    // what the user typed before the lookup is still there
    expect(screen.getByLabelText('Nome social')).toHaveValue('Mari')
    expect(cpf).toHaveValue('111.444.777-35')
  })

  it("does not carry the first person's data into a second lookup", async () => {
    mockedLookup.mockResolvedValueOnce(lookupPerson([])).mockResolvedValueOnce({
      ...lookupPerson([]),
      name: 'João Outro',
      cpf: '11144477735',
      email: null,
      address: null,
      gender: 'Masculino',
      patientPhones: [{ id: '2', number: '21888880000', label: 'celular' }],
    })
    const onSubmit = renderForm()
    await lookUp()
    const cpf = screen.getByLabelText(/^CPF \*/)
    await userEvent.clear(cpf)
    await userEvent.type(cpf, '111.444.777-35')
    await userEvent.tab()
    await screen.findByDisplayValue('João Outro')

    expect(screen.getByLabelText(/^E-mail \*/)).toHaveValue('')
    expect(screen.getByLabelText(/^Endereço \*/)).toHaveValue('')
    expect(screen.getAllByLabelText('Número').map((el) => (el as HTMLInputElement).value)).toEqual(['21888880000'])
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it("does not keep the first person's data after re-formatting the CPF and then changing it", async () => {
    // same CPF finds the same person again; the second CPF finds nobody
    mockedLookup.mockImplementation(async (cpf: string) => (cpf.replace(/\D/g, '') === '52998224725' ? lookupPerson([]) : null))
    renderForm()
    const cpf = screen.getByLabelText(/^CPF \*/)
    await userEvent.type(cpf, '52998224725')
    await userEvent.tab()
    await screen.findByText(LOCKED_HINT)
    fireEvent.change(cpf, { target: { value: VALID_CPF } }) // same digits, now formatted
    fireEvent.blur(cpf)
    await new Promise((r) => setTimeout(r, 0))
    await userEvent.clear(cpf)
    await userEvent.type(cpf, '111.444.777-35')
    await userEvent.tab()

    await waitFor(() => expect(screen.getByLabelText(/^Nome \*/)).toHaveValue(''))
    expect(mockedLookup).toHaveBeenCalledTimes(2)
  })

  it('ignores a lookup that answers after the CPF was changed', async () => {
    let answer: (value: ReturnType<typeof lookupPerson>) => void = () => {}
    mockedLookup.mockReturnValue(new Promise((resolve) => { answer = resolve }))
    renderForm()
    const cpf = screen.getByLabelText(/^CPF \*/)
    await userEvent.type(cpf, VALID_CPF)
    await userEvent.tab()
    await userEvent.clear(cpf)
    await userEvent.type(cpf, '111.444')
    answer(lookupPerson([]))
    await new Promise((r) => setTimeout(r, 0))

    expect(screen.queryByText(LOCKED_HINT)).not.toBeInTheDocument()
    expect(screen.getByLabelText(/^Nome \*/)).toHaveValue('')
  })

  it('still submits the locked values', async () => {
    mockedLookup.mockResolvedValue(lookupPerson([]))
    const onSubmit = renderForm()
    await lookUp()
    await userEvent.click(screen.getByLabelText(/^Cirurgião dentista \*/))
    await userEvent.click(await screen.findByRole('button', { name: 'Dra. Ana Souza' }))
    await userEvent.type(screen.getByLabelText(/^Ordem de serviço/), 'OS-1')
    await userEvent.click(screen.getByRole('button', { name: 'Cadastrar' }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      name: 'Maria Existente',
      gender: 'Feminino',
      email: 'maria@x.com',
      cpf: VALID_CPF,
      patient_phones_attributes: [{ number: '11999990000', label: 'celular' }],
    })
  })

  describe("dentist's clinic", () => {
    async function pickDentist() {
      await userEvent.click(screen.getByLabelText(/^Cirurgião dentista \*/))
      await userEvent.click(await screen.findByRole('button', { name: 'Dra. Ana Souza' }))
    }

    it('shows the clinic select with the personal one chosen and submits its id', async () => {
      clinicsByDentist['7'] = TWO_CLINICS
      mockedLookup.mockResolvedValue(null)
      const onSubmit = renderForm()
      expect(screen.queryByLabelText('Clínica do dentista')).not.toBeInTheDocument()
      await fillValidForm()
      const select = await screen.findByLabelText('Clínica do dentista')
      expect(select).toHaveValue('11')
      expect(screen.getAllByRole('option', { name: /Pessoal Ana|Clínica Sorriso/ }).map((o) => o.textContent)).toEqual([
        'Pessoal Ana',
        'Clínica Sorriso',
      ])
      await userEvent.selectOptions(select, '12')
      await userEvent.click(screen.getByRole('button', { name: 'Cadastrar' }))
      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
      expect(onSubmit.mock.calls[0][0]).toMatchObject({ requesting_dentist_clinic_id: 12 })
    })

    it('with a single clinic shows no select and sends no clinic', async () => {
      clinicsByDentist['7'] = [TWO_CLINICS[0]]
      mockedLookup.mockResolvedValue(null)
      const onSubmit = renderForm()
      await fillValidForm()
      expect(screen.queryByLabelText('Clínica do dentista')).not.toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Cadastrar' }))
      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
      expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('requesting_dentist_clinic_id')
    })

    it('resets the clinic when the dentist changes', async () => {
      clinicsByDentist['7'] = TWO_CLINICS
      clinicsByDentist['8'] = [
        { id: '21', name: 'Pessoal Beto', personal: true },
        { id: '22', name: 'Outra', personal: false },
      ]
      renderForm()
      await pickDentist()
      await userEvent.selectOptions(await screen.findByLabelText('Clínica do dentista'), '12')
      await userEvent.click(screen.getByLabelText(/^Cirurgião dentista \*/))
      await userEvent.click(await screen.findByRole('button', { name: 'Dr. Beto Lima' }))
      // 12 belonged to the previous dentist: the field restarts on the new one's personal clinic
      await waitFor(() => expect(screen.getByLabelText('Clínica do dentista')).toHaveValue('21'))
    })

    it('in edit mode the blank option keeps the current clinic, and reads "Automática" after the dentist changes', async () => {
      clinicsByDentist['7'] = TWO_CLINICS
      clinicsByDentist['8'] = [
        { id: '21', name: 'Pessoal Beto', personal: true },
        { id: '22', name: 'Outra', personal: false },
      ]
      render(
        <MemoryRouter>
          <CenterPatientForm
            clinicId="9"
            defaultValues={{ ...emptyCenterPatientFormValues, requestingDentistId: '7' }}
            submitLabel="Salvar"
            onSubmit={vi.fn()}
            original={{ id: '5', requestingDentist: { id: '7', name: 'Dra. Ana Souza', email: 'ana@x.com' } } as never}
          />
        </MemoryRouter>,
      )
      const blank = async () =>
        ((await screen.findByLabelText('Clínica do dentista')) as HTMLSelectElement).options[0].textContent
      expect(await blank()).toBe('Manter a atual')
      expect(screen.getByLabelText('Clínica do dentista')).toHaveValue('')

      await userEvent.click(screen.getByLabelText(/^Cirurgião dentista \*/))
      await userEvent.click(await screen.findByRole('button', { name: 'Dr. Beto Lima' }))
      await waitFor(async () => expect(await blank()).toBe('Automática'))
      expect(screen.queryByRole('option', { name: 'Manter a atual' })).not.toBeInTheDocument()
    })

    it('keeps the clinic through a CPF lookup', async () => {
      clinicsByDentist['7'] = TWO_CLINICS
      mockedLookup.mockResolvedValue(lookupPerson([]))
      renderForm()
      await pickDentist()
      await userEvent.selectOptions(await screen.findByLabelText('Clínica do dentista'), '12')
      await userEvent.type(screen.getByLabelText(/^CPF \*/), VALID_CPF)
      await userEvent.tab()
      await screen.findByText('Paciente já cadastrado. Os dados foram preenchidos.')
      expect(screen.getByLabelText('Clínica do dentista')).toHaveValue('12')
      expect(screen.getByLabelText('Clínica do dentista')).toBeEnabled()
    })
  })
})
