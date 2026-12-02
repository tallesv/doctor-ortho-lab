export type LabEvaluationStatus = 'requested' | 'answered'
export type LabEvaluationDentition = 'permanent' | 'mixed' | 'deciduous'
export type LabEvaluationOpinion = 'orthodontic' | 'ortho_surgical' | 'orthopedic'

export interface LabEvaluation {
  id: string
  /** YYYY-MM-DD */
  takenOn: string
  dentition: LabEvaluationDentition
  opinion: LabEvaluationOpinion
  status: LabEvaluationStatus
  createdAt: string
  answeredAt: string | null
}
