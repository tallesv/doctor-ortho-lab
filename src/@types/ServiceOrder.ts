export type ServiceOrderStatus = 'aguardando_analise' | 'em_analise' | 'concluida'
export type Dentition = 'permanente' | 'mista' | 'decidua'
export type PlanningOpinion = 'ortodontico' | 'orto_cirurgico' | 'ortopedico'

export interface ServiceOrderFiles {
  upperArchScan: string
  lowerArchScan: string
  cephalometric: string
}

export interface ServiceOrder {
  id: string
  number: string
  branchId: string
  // Denormalized on the record itself: the Detail page is shared by all three
  // roles, and an Orthodontist/Admin cannot fetch the Center's /branches list
  // to resolve this name client-side.
  branchName: string
  documentationCenterName: string
  orthodontistName: string
  orthodontistEmail: string
  dentition: Dentition
  planningOpinion: PlanningOpinion
  status: ServiceOrderStatus
  adminChanged: boolean
  files: ServiceOrderFiles
  diagnosticReportUrl?: string
  treatmentPlanReportUrl?: string
  createdAt: string
}

export interface CreateServiceOrderInput {
  number: string
  branchId: string
  branchName: string
  documentationCenterName: string
  orthodontistName: string
  orthodontistEmail: string
  dentition: Dentition
  planningOpinion: PlanningOpinion
  files: ServiceOrderFiles
}
