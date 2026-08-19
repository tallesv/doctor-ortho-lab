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
  // Present on every real API response; intentionally never read or
  // rendered anywhere in the UI (LGPD — patient names must not appear).
  patientName: string
  age: number | null
  dentition: RealDentition
  opinion: RealPlanningOpinion
  upperArch: string | null
  lowerArch: string | null
  profileTeleradiography: string | null
  createdAt: string
  updatedAt: string
  branch: RealServiceOrderBranch
  orthodontist: RealServiceOrderOrthodontist
}

export interface CreateServiceOrderByEmailInput {
  branchId: string
  orthodontistEmail: string
  orderNumber: string
  // Sent as `service_order.patient_name` on the wire. This app never
  // collects or displays a real patient name (LGPD) — Centro's creation
  // flow sends the orthodontist's own name here instead, satisfying the
  // backend's non-null field without ever handling real patient data.
  patientName: string
  dentition: RealDentition
  opinion: RealPlanningOpinion
  upperArch: string
  lowerArch: string
  profileTeleradiography: string
}
