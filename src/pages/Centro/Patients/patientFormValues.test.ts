import { describe, expect, it } from 'vitest'
import type { CenterPatient, PersonLookup } from '@/@types'
import {
  centerPatientSchema,
  emptyCenterPatientFormValues,
  fromLookup,
  lockedFromLookup,
  mergeLookup,
  restoreBeforeLookup,
  toFormValues,
  toPatientInput,
  type CenterPatientFormValues,
} from './patientFormValues'

const valid: CenterPatientFormValues = {
  ...emptyCenterPatientFormValues,
  requestingDentistId: '3',
  registrationNumber: 'A-1',
  name: 'Maria Silva',
  birthdate: '2010-05-01',
  cpf: '529.982.247-25',
  gender: 'Feminino',
  address: 'Rua 1',
  email: 'maria@example.com',
  phones: [{ number: '11999990000', label: 'celular' }],
}

function errorsOf(values: CenterPatientFormValues) {
  const result = centerPatientSchema.safeParse(values)
  if (result.success) return []
  return result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
}

const patient: CenterPatient = {
  id: '9',
  personId: '4',
  clinicId: '7',
  name: 'Maria Silva',
  socialName: null,
  birthdate: '2010-05-01',
  age: 14,
  cpf: '52998224725',
  rg: null,
  gender: 'Feminino',
  email: 'maria@example.com',
  address: 'Rua 1',
  indicatedBy: null,
  profession: null,
  maritalStatus: null,
  education: null,
  motherName: 'Ana',
  motherProfession: null,
  motherPhone: null,
  motherEmail: null,
  motherCpf: '11144477735',
  fatherName: null,
  fatherProfession: null,
  fatherPhone: null,
  fatherEmail: null,
  fatherCpf: null,
  responsible: 'mother',
  registrationNumber: 'A-1',
  requestingDentist: { id: '3', name: 'Dr. X', email: 'x@x.com' },
  patientPhones: [
    { id: '11', number: '1111', label: 'celular' },
    { id: '12', number: '2222', label: null },
  ],
  personUpdatedAt: null,
  personUpdatedBy: null,
}

describe('centerPatientSchema', () => {
  it('accepts a complete form', () => {
    expect(errorsOf(valid)).toEqual([])
  })

  it('flags the required fields with the required key', () => {
    const errors = errorsOf({
      ...emptyCenterPatientFormValues,
      phones: [],
    })
    const paths = errors.map((e) => e.path)
    for (const field of [
      'requestingDentistId',
      'registrationNumber',
      'name',
      'birthdate',
      'cpf',
      'gender',
      'address',
      'email',
    ]) {
      expect(paths).toContain(field)
    }
    expect(errors.find((e) => e.path === 'name')?.message).toBe('patients:form.errors.required')
    expect(errors.find((e) => e.path === 'phones')?.message).toBe(
      'patients:form.errors.phoneRequired',
    )
  })

  it('rejects an invalid CPF', () => {
    expect(errorsOf({ ...valid, cpf: '111.111.111-11' })).toContainEqual({
      path: 'cpf',
      message: 'patients:form.errors.invalidCpf',
    })
  })

  it('rejects a future birthdate', () => {
    expect(errorsOf({ ...valid, birthdate: '2999-01-01' })).toContainEqual({
      path: 'birthdate',
      message: 'patients:form.errors.futureDate',
    })
  })

  it('requires the CPF of the parent who is the guardian', () => {
    expect(errorsOf({ ...valid, responsible: 'mother' })).toContainEqual({
      path: 'mother.cpf',
      message: 'patients:form.errors.parentCpfRequired',
    })
    expect(
      errorsOf({ ...valid, responsible: 'mother', mother: { ...valid.mother, cpf: '529.982.247-25' } }),
    ).toEqual([])
  })

  it('ignores stale invalid fields of a parent marked "Não informado"', () => {
    const stale = { ...valid.mother, notInformed: true, cpf: '123', email: 'nope' }
    expect(errorsOf({ ...valid, mother: stale })).toEqual([])
  })

  it('does not require the CPF of a "Não informado" parent that is not the guardian', () => {
    expect(
      errorsOf({ ...valid, father: { ...valid.father, notInformed: true, cpf: '' } }),
    ).toEqual([])
  })

  it('rejects a "Não informado" parent as the guardian', () => {
    const mother = { ...valid.mother, notInformed: true, cpf: '529.982.247-25' }
    expect(errorsOf({ ...valid, responsible: 'mother', mother })).toEqual([
      { path: 'responsible', message: 'patients:form.errors.responsibleNotInformed' },
    ])
  })

  it('rejects an invalid parent CPF or email when the parent is informed', () => {
    const mother = { ...valid.mother, cpf: '123', email: 'nope' }
    const paths = errorsOf({ ...valid, mother }).map((e) => e.path)
    expect(paths).toEqual(['mother.email', 'mother.cpf'])
  })

  it('rejects an invalid email', () => {
    expect(errorsOf({ ...valid, email: 'nope' })).toContainEqual({
      path: 'email',
      message: 'patients:form.errors.invalidEmail',
    })
  })
})

describe('toFormValues', () => {
  it('maps a patient to form values', () => {
    const values = toFormValues(patient)
    expect(values.requestingDentistId).toBe('3')
    expect(values.registrationNumber).toBe('A-1')
    expect(values.mother.name).toBe('Ana')
    expect(values.mother.cpf).toBe('11144477735')
    expect(values.responsible).toBe('mother')
    expect(values.phones).toEqual([
      { id: '11', number: '1111', label: 'celular' },
      { id: '12', number: '2222', label: '' },
    ])
  })

  it('keeps a phone without label unlabeled, so saving does not rewrite the shared phone', () => {
    const input = toPatientInput(toFormValues(patient), patient)
    expect(input.patient_phones_attributes).toEqual([
      { id: 11, number: '1111', label: 'celular' },
      { id: 12, number: '2222', label: null },
    ])
  })
})

describe('fromLookup', () => {
  it('maps personal data only, with phones stripped of ids', () => {
    const person = {
      ...patient,
      id: '4',
      updatedAt: null,
      updatedBy: null,
      patientIdsInMyClinics: [],
    } as unknown as PersonLookup
    const values = fromLookup(person)
    expect(values.name).toBe('Maria Silva')
    expect(values.phones).toEqual([
      { number: '1111', label: 'celular' },
      { number: '2222', label: '' },
    ])
    expect(values).not.toHaveProperty('registrationNumber')
    expect(values).not.toHaveProperty('requestingDentistId')
    // per-clinic / typed fields the lookup never returns
    expect(values).not.toHaveProperty('indicatedBy')
    expect(values).not.toHaveProperty('cpf')
  })
})

const lookupOf = (overrides: Partial<CenterPatient> = {}) =>
  ({
    ...patient,
    ...overrides,
    id: '4',
    updatedAt: null,
    updatedBy: null,
    patientIdsInMyClinics: [],
  }) as unknown as PersonLookup

describe('mergeLookup', () => {
  it('lets the person data win and keeps what the user typed where the person is blank', () => {
    const current: CenterPatientFormValues = {
      ...valid,
      name: 'Digitado',
      socialName: 'Mari',
      indicatedBy: 'Dr. Indicação',
      cpf: '529.982.247-25',
      father: { ...valid.father, name: 'Pai Digitado' },
      phones: [
        { number: '11-11', label: 'celular' },
        { number: '11 9876-5432', label: 'recado' },
        { number: '', label: 'celular' },
      ],
    }
    const merged = mergeLookup(current, fromLookup(lookupOf()))
    expect(merged.name).toBe('Maria Silva')
    expect(merged.socialName).toBe('Mari')
    expect(merged.indicatedBy).toBe('Dr. Indicação')
    expect(merged.cpf).toBe('529.982.247-25')
    expect(merged.mother.name).toBe('Ana')
    expect(merged.father.name).toBe('Pai Digitado')
    expect(merged.registrationNumber).toBe('A-1')
    // person phones first; typed numbers the person lacks (by digits) stay, blanks go
    expect(merged.phones).toEqual([
      { number: '1111', label: 'celular' },
      { number: '2222', label: '' },
      { number: '11 9876-5432', label: 'recado' },
    ])
  })

  it('keeps a parent marked "Não informado" when the person has no data for that parent', () => {
    const current = { ...valid, father: { ...valid.father, notInformed: true } }
    const merged = mergeLookup(current, fromLookup(lookupOf()))
    expect(merged.father.notInformed).toBe(true)
    expect(merged.mother.notInformed).toBe(false)
  })
})

describe('lockedFromLookup', () => {
  it('locks only the fields the person already has, and counts their phones', () => {
    const locked = lockedFromLookup(fromLookup(lookupOf()))
    expect([...locked.fields].sort()).toEqual(
      ['address', 'birthdate', 'email', 'gender', 'mother.cpf', 'mother.name', 'name', 'responsible'].sort(),
    )
    expect(locked.phones).toBe(2)
  })
})

describe('restoreBeforeLookup', () => {
  it("puts back the parent the user had and drops the person's phones", () => {
    const before: CenterPatientFormValues = {
      ...emptyCenterPatientFormValues,
      socialName: 'Mari',
      mother: { ...emptyCenterPatientFormValues.mother, notInformed: true },
      phones: [{ number: '(11) 3333-4444', label: '' }],
    }
    const fromPerson = fromLookup(lookupOf({ name: 'Maria', motherName: 'Ana', patientPhones: [{ id: '1', number: '11999990000', label: 'celular' }] } as Partial<CenterPatient>))
    const merged = mergeLookup(before, fromPerson)
    expect(merged.mother.notInformed).toBe(false)
    const afterLookup = { ...merged, phones: [...merged.phones, { number: '21777770000', label: '' }] }

    const restored = restoreBeforeLookup(afterLookup, before, lockedFromLookup(fromPerson), merged.phones.length)

    expect(restored.name).toBe('')
    expect(restored.socialName).toBe('Mari')
    expect(restored.mother).toMatchObject({ notInformed: true, name: '' })
    expect(restored.phones.map((p) => p.number)).toEqual(['(11) 3333-4444', '21777770000'])
  })

  it('leaves one empty phone row when nothing was typed', () => {
    const fromPerson = fromLookup(lookupOf({ patientPhones: [{ id: '1', number: '11999990000', label: 'celular' }] } as Partial<CenterPatient>))
    const merged = mergeLookup(emptyCenterPatientFormValues, fromPerson)
    const restored = restoreBeforeLookup(merged, emptyCenterPatientFormValues, lockedFromLookup(fromPerson), merged.phones.length)
    expect(restored.phones).toEqual(emptyCenterPatientFormValues.phones)
  })
})

describe('toPatientInput', () => {
  it('sends null parent fields when the parent is "Não informado"', () => {
    const input = toPatientInput({
      ...valid,
      mother: { ...valid.mother, notInformed: true, name: 'Ana', cpf: '111' },
    })
    expect(input.mother_name).toBeNull()
    expect(input.mother_cpf).toBeNull()
    expect(input.mother_phone).toBeNull()
  })

  it("sends the dentist's clinic as a number only when chosen", () => {
    expect(toPatientInput({ ...valid, requestingDentistClinicId: '12' }).requesting_dentist_clinic_id).toBe(12)
    expect(toPatientInput({ ...valid, requestingDentistClinicId: '' })).not.toHaveProperty('requesting_dentist_clinic_id')
  })

  it('sends the center fields and none of the agenda ones', () => {
    const input = toPatientInput(valid)
    expect(input.requesting_dentist_id).toBe(3)
    expect(input.registration_number).toBe('A-1')
    expect(input).not.toHaveProperty('stage')
    expect(input).not.toHaveProperty('adm_id')
    expect(input).not.toHaveProperty('responsible_dentist_id')
  })

  it('marks removed phones with _destroy', () => {
    const values = toFormValues(patient)
    values.phones = [values.phones[0]]
    const input = toPatientInput(values, patient)
    expect(input.patient_phones_attributes).toEqual([
      { id: 11, number: '1111', label: 'celular' },
      { id: 12, number: '2222', _destroy: true },
    ])
  })
})
