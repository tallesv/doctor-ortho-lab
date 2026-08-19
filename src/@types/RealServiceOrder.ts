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

export interface CreateBranchServiceOrderInput {
  branchId: string
  orthodontistFirebaseId: string
  orderNumber: string
  patientName: string
  age: number
  dentition: RealDentition
  opinion: RealPlanningOpinion
  upperArch: string
  lowerArch: string
  profileTeleradiography: string
}
