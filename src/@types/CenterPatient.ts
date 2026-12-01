export interface CenterPatientPhone {
  id: string
  number: string
  label: string | null
}

export interface CenterPatientPerson {
  name: string
  socialName: string | null
  birthdate: string | null
  age: number | null
  cpf: string | null
  rg: string | null
  gender: string | null
  email: string | null
  address: string | null
  indicatedBy: string | null
  profession: string | null
  maritalStatus: string | null
  education: string | null
  motherName: string | null
  motherProfession: string | null
  motherPhone: string | null
  motherEmail: string | null
  motherCpf: string | null
  fatherName: string | null
  fatherProfession: string | null
  fatherPhone: string | null
  fatherEmail: string | null
  fatherCpf: string | null
  responsible: 'mother' | 'father' | null
  patientPhones: CenterPatientPhone[]
}

export interface CenterPatientUserRef {
  id: string
  name: string
  email?: string | null
}

export interface CenterPatient extends CenterPatientPerson {
  id: string
  personId: string
  clinicId: string
  registrationNumber: string | null
  requestingDentist: CenterPatientUserRef | null
  personUpdatedAt: string | null
  personUpdatedBy: { id: string; name: string } | null
}

export interface PersonLookup extends CenterPatientPerson {
  id: string
  updatedAt: string | null
  updatedBy: { id: string; name: string } | null
  patientIdsInMyClinics: number[]
}
