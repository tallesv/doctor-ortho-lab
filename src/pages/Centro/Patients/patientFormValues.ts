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
  /** Clínica do dentista que recebe a documentação; vazio = a pessoal (ou a atual, na edição). */
  requestingDentistClinicId: string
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
  requestingDentistClinicId: '',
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
    requestingDentistClinicId: text(),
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
    // a API não devolve a clínica escolhida; vazio mantém o comportamento atual
    requestingDentistClinicId: '',
    registrationNumber: patient.registrationNumber ?? '',
    ...personValues(patient),
    // Sem rótulo continua sem rótulo (''): virar 'celular' reescreveria o
    // telefone compartilhado a cada save e marcaria o centro como quem alterou.
    phones: patient.patientPhones.map((p) => ({
      id: p.id,
      number: p.number,
      label: p.label ?? '',
    })),
  }
}

/**
 * Dados pessoais de uma pessoa já cadastrada por outra clínica, para pré-preencher
 * o formulário. Os telefones entram sem id: o backend só acrescenta os números
 * que a pessoa ainda não tem. Ficam de fora o CPF (vale o digitado) e o
 * "Indicado por", que é da ficha de cada clínica e o lookup não devolve.
 */
export function fromLookup(person: PersonLookup): Partial<CenterPatientFormValues> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { cpf, indicatedBy, ...values } = personValues(person)
  return {
    ...values,
    phones: person.patientPhones.map((p) => ({ number: p.number, label: p.label ?? '' })),
  }
}

const digits = (v: string) => v.replace(/\D/g, '')
const PARENT_KEYS = ['name', 'profession', 'phone', 'email', 'cpf'] as const

/**
 * Junta o lookup ao que já está no formulário: o dado da pessoa vence; o que
 * ela tem em branco mantém o que o usuário digitou. Telefones: os da pessoa
 * primeiro, depois os digitados que ela não tem (comparando só os dígitos).
 */
export function mergeLookup(
  current: CenterPatientFormValues,
  lookup: Partial<CenterPatientFormValues>,
): CenterPatientFormValues {
  const merged: CenterPatientFormValues = { ...current }
  const target = merged as Record<string, unknown>
  for (const [key, value] of Object.entries(lookup)) {
    if (key === 'phones' || key === 'father' || key === 'mother') continue
    if (typeof value === 'string' && value !== '') target[key] = value
  }
  for (const p of ['father', 'mother'] as const) {
    const from = lookup[p]
    if (!from) continue
    const base = current[p]
    const hasData = PARENT_KEYS.some((k) => from[k] !== '')
    merged[p] = {
      notInformed: hasData ? false : base.notInformed,
      name: from.name || base.name,
      profession: from.profession || base.profession,
      phone: from.phone || base.phone,
      email: from.email || base.email,
      cpf: from.cpf || base.cpf,
    }
  }
  const known = new Set((lookup.phones ?? []).map((p) => digits(p.number)))
  const extra = current.phones.filter((p) => digits(p.number) !== '' && !known.has(digits(p.number)))
  const phones = [...(lookup.phones ?? []), ...extra]
  if (phones.length) merged.phones = phones
  return merged
}

/**
 * O que a pessoa encontrada já tem fica só-leitura no cadastro (o backend só
 * preenche campos vazios, então editar ali seria descartado em silêncio):
 * os caminhos dos campos preenchidos e quantos telefones (os primeiros da
 * lista, ver mergeLookup) são dela.
 */
export function lockedFromLookup(lookup: Partial<CenterPatientFormValues>): { fields: Set<string>; phones: number } {
  const fields = new Set<string>()
  for (const [key, value] of Object.entries(lookup)) {
    if (typeof value === 'string' && value !== '') fields.add(key)
  }
  for (const p of ['father', 'mother'] as const) {
    const from = lookup[p]
    if (!from) continue
    for (const k of PARENT_KEYS) if (from[k] !== '') fields.add(`${p}.${k}`)
  }
  return { fields, phones: lookup.phones?.length ?? 0 }
}

/**
 * Desfaz o lookup quando o CPF muda: os campos que vieram da pessoa (os
 * travados) voltam ao que estava no formulário antes da consulta, e os
 * telefones dela saem — ficam os que o usuário tinha e os que acrescentou
 * depois. Sem isso, os dados de uma pessoa iriam para outra (ou para uma nova).
 */
export function restoreBeforeLookup(
  current: CenterPatientFormValues,
  before: CenterPatientFormValues,
  locked: ReturnType<typeof lockedFromLookup>,
  mergedPhones: number,
): CenterPatientFormValues {
  const restored: CenterPatientFormValues = {
    ...current,
    father: { ...current.father },
    mother: { ...current.mother },
  }
  const target = restored as Record<string, unknown>
  for (const path of locked.fields) {
    const [head, sub] = path.split('.')
    if (head === 'father' || head === 'mother') {
      const parent = restored[head] as Record<string, unknown>
      parent[sub] = (before[head] as Record<string, unknown>)[sub]
      parent.notInformed = before[head].notInformed
    } else {
      target[head] = (before as Record<string, unknown>)[head]
    }
  }
  const typedBefore = before.phones.filter((p) => digits(p.number) !== '')
  const addedAfter = current.phones.slice(mergedPhones)
  const phones = [...typedBefore, ...addedAfter]
  restored.phones = phones.length ? phones : emptyCenterPatientFormValues.phones
  return restored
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
    ...(values.requestingDentistClinicId && {
      requesting_dentist_clinic_id: Number(values.requestingDentistClinicId),
    }),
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
