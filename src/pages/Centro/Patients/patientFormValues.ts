import { z } from 'zod'
import type { CenterPatient, PersonLookup } from '@/@types'
import { isValidCpf } from '@/utils/isValidCpf'

export type ParentFormValues = {
  notInformed: boolean
  name: string
  profession: string
  phone: string
  email: string
  cpf: string
}

export type CenterPatientFormValues = {
  requestingDentistId: string
  registrationNumber: string
  name: string
  socialName: string
  birthdate: string // YYYY-MM-DD
  cpf: string
  rg: string
  gender: string
  email: string
  phones: { id?: string; number: string; label: string }[]
  address: string
  indicatedBy: string
  profession: string
  maritalStatus: string
  education: string
  father: ParentFormValues
  mother: ParentFormValues
  responsible: 'mother' | 'father' | ''
}

const emptyParent: ParentFormValues = {
  notInformed: false,
  name: '',
  profession: '',
  phone: '',
  email: '',
  cpf: '',
}

export const emptyCenterPatientFormValues: CenterPatientFormValues = {
  requestingDentistId: '',
  registrationNumber: '',
  name: '',
  socialName: '',
  birthdate: '',
  cpf: '',
  rg: '',
  gender: '',
  email: '',
  phones: [{ number: '', label: 'celular' }],
  address: '',
  indicatedBy: '',
  profession: '',
  maritalStatus: '',
  education: '',
  father: emptyParent,
  mother: emptyParent,
  responsible: '',
}

const required = 'patients:form.errors.required'
const invalidEmail = 'patients:form.errors.invalidEmail'
const invalidCpf = 'patients:form.errors.invalidCpf'

const text = () => z.string()
const requiredText = () => text().trim().min(1, required)
// Os campos do responsável são validados no superRefine, que ignora quem está
// como "Não informado" (os campos ficam ocultos e podem ter lixo).
const parentSchema = z.object({
  notInformed: z.boolean(),
  name: text(),
  profession: text(),
  phone: text(),
  email: text(),
  cpf: text(),
})

export const centerPatientSchema = z
  .object({
    requestingDentistId: requiredText(),
    registrationNumber: requiredText(),
    name: requiredText(),
    socialName: text(),
    birthdate: requiredText().refine(
      // YYYY-MM-DD compares lexicographically; local today avoids UTC off-by-one.
      (v) => v === '' || v <= new Date().toLocaleDateString('en-CA'),
      'patients:form.errors.futureDate',
    ),
    cpf: requiredText().refine((v) => v === '' || isValidCpf(v), invalidCpf),
    rg: text(),
    gender: requiredText(),
    email: requiredText().refine((v) => v === '' || z.string().email().safeParse(v).success, invalidEmail),
    phones: z
      .array(
        z.object({
          id: z.string().optional(),
          number: requiredText(),
          label: text(),
        }),
      )
      .min(1, 'patients:form.errors.phoneRequired'),
    address: requiredText(),
    indicatedBy: text(),
    profession: text(),
    maritalStatus: text(),
    education: text(),
    father: parentSchema,
    mother: parentSchema,
    responsible: z.enum(['mother', 'father', '']),
  })
  .superRefine((values, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path, message })

    for (const key of ['mother', 'father'] as const) {
      const parent = values[key]
      if (parent.notInformed) continue
      if (parent.email !== '' && !z.string().email().safeParse(parent.email).success) {
        issue([key, 'email'], invalidEmail)
      }
      if (parent.cpf !== '' && !isValidCpf(parent.cpf)) issue([key, 'cpf'], invalidCpf)
    }

    if (values.responsible === '') return
    const parent = values[values.responsible]
    if (parent.notInformed) {
      issue(['responsible'], 'patients:form.errors.responsibleNotInformed')
    } else if (parent.cpf === '') {
      issue([values.responsible, 'cpf'], 'patients:form.errors.parentCpfRequired')
    }
  })

type PersonFields = Omit<CenterPatient, 'id' | 'personId' | 'clinicId' | 'registrationNumber' | 'requestingDentist' | 'personUpdatedAt' | 'personUpdatedBy'>

function parentFromPerson(person: PersonFields, p: 'mother' | 'father'): ParentFormValues {
  return {
    notInformed: false,
    name: person[`${p}Name`] ?? '',
    profession: person[`${p}Profession`] ?? '',
    phone: person[`${p}Phone`] ?? '',
    email: person[`${p}Email`] ?? '',
    cpf: person[`${p}Cpf`] ?? '',
  }
}

function personValues(person: PersonFields) {
  return {
    name: person.name,
    socialName: person.socialName ?? '',
    birthdate: person.birthdate ?? '',
    cpf: person.cpf ?? '',
    rg: person.rg ?? '',
    gender: person.gender ?? '',
    email: person.email ?? '',
    address: person.address ?? '',
    indicatedBy: person.indicatedBy ?? '',
    profession: person.profession ?? '',
    maritalStatus: person.maritalStatus ?? '',
    education: person.education ?? '',
    father: parentFromPerson(person, 'father'),
    mother: parentFromPerson(person, 'mother'),
    responsible: person.responsible ?? ('' as const),
  }
}

export function toFormValues(patient: CenterPatient): CenterPatientFormValues {
  return {
    requestingDentistId: patient.requestingDentist?.id ?? '',
    registrationNumber: patient.registrationNumber ?? '',
    ...personValues(patient),
    phones: patient.patientPhones.map((p) => ({
      id: p.id,
      number: p.number,
      label: p.label ?? 'celular',
    })),
  }
}

/**
 * Dados pessoais de uma pessoa já cadastrada por outra clínica, para pré-preencher
 * o formulário. Os telefones entram sem id: o backend só acrescenta os números
 * que a pessoa ainda não tem.
 */
export function fromLookup(person: PersonLookup): Partial<CenterPatientFormValues> {
  return {
    ...personValues(person),
    phones: person.patientPhones.map((p) => ({ number: p.number, label: p.label ?? 'celular' })),
  }
}

const orNull = (v: string) => (v === '' ? null : v)

export function toPatientInput(values: CenterPatientFormValues, original?: CenterPatient) {
  const parent = (p: ParentFormValues) => {
    const v = p.notInformed ? emptyParent : p
    return {
      name: orNull(v.name),
      profession: orNull(v.profession),
      phone: orNull(v.phone),
      email: orNull(v.email),
      cpf: orNull(v.cpf),
    }
  }
  const father = parent(values.father)
  const mother = parent(values.mother)
  const keptIds = new Set(values.phones.map((p) => p.id))
  const removed = (original?.patientPhones ?? [])
    .filter((p) => !keptIds.has(p.id))
    .map((p) => ({ id: Number(p.id), number: p.number, _destroy: true }))

  return {
    requesting_dentist_id: values.requestingDentistId ? Number(values.requestingDentistId) : null,
    registration_number: orNull(values.registrationNumber),
    name: values.name,
    social_name: orNull(values.socialName),
    birthdate: orNull(values.birthdate),
    cpf: orNull(values.cpf),
    rg: orNull(values.rg),
    gender: orNull(values.gender),
    email: orNull(values.email),
    address: orNull(values.address),
    indicated_by: orNull(values.indicatedBy),
    profession: orNull(values.profession),
    marital_status: orNull(values.maritalStatus),
    education: orNull(values.education),
    father_name: father.name,
    father_profession: father.profession,
    father_phone: father.phone,
    father_email: father.email,
    father_cpf: father.cpf,
    mother_name: mother.name,
    mother_profession: mother.profession,
    mother_phone: mother.phone,
    mother_email: mother.email,
    mother_cpf: mother.cpf,
    responsible: values.responsible || null,
    patient_phones_attributes: [
      ...values.phones.map((p) => ({
        ...(p.id !== undefined && { id: Number(p.id) }),
        number: p.number,
        label: orNull(p.label),
      })),
      ...removed,
    ],
  }
}
