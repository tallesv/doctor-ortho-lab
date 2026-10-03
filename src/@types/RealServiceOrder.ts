export type RealServiceOrderStatus = 'sent' | 'answered'
export type RealDentition = 'permanent' | 'mixed' | 'deciduous'
export type RealPlanningOpinion = 'orthodontic' | 'ortho_surgical' | 'orthopedic'

export interface RealServiceOrderBranch {
  id: string
  documentationCenterId: string
  name: string
}

export interface RealServiceOrderOrthodontist {
  id: string
  name: string
  email: string
  phoneNumber: string
  specialty: string
  firebaseId: string
}

export interface RealServiceOrder {
  id: string
  branchId: string
  orthodontistId: string
  orderNumber: string
  status: RealServiceOrderStatus
  requestDate: string
  responseDate: string | null
  // Nullable because pre-existing Service Orders (created before patient
  // provisioning shipped) predate this field and have no patient_id in the
  // database.
  patientId: string | null
  // Real patient data, collected on Centro's creation form and shown on
  // the OS Detail page (RealServiceOrderDetailPage) — access is gated by
  // that page's existing role/ownership checks, not by omitting the data
  // from the UI. `age` is nullable because older records, or orders created
  // through a different path (e.g. the not-yet-built Orthodontist
  // self-creation flow, sub-project 4b), may not have it set.
  patientName: string
  age: number | null
  dentition: RealDentition
  opinion: RealPlanningOpinion
  upperArch: string | null
  lowerArch: string | null
  profileTeleradiography: string | null
  reportUrl: string | null // Alternativa do Plano de Tratamento
  reportSummaryUrl: string | null // Relatório do Sumário
  image1: string | null
  image2: string | null
  image3: string | null
  createdAt: string
  updatedAt: string
  branch: RealServiceOrderBranch
  orthodontist: RealServiceOrderOrthodontist
}

export interface CreateBranchServiceOrderInput {
  branchId: string
  orthodontistFirebaseId: string
  orderNumber: string
  patientId: string
  patientName: string
  age: number
  dentition: RealDentition
  opinion: RealPlanningOpinion
  upperArch: string
  lowerArch: string
  profileTeleradiography: string
  // Collected on the New Service Order form itself (moved from the OS
  // Detail page's admin-only post-creation upload flow). Only image3
  // (Fotografias Intraorais) is optional.
  image1: string
  image2: string
  image3?: string
}
