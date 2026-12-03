import type { DocumentCategory, DocumentSlot } from './PatientDocument'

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

/**
 * Row of the LAB queue and header of the LAB detail (`GET /lab_evaluations`).
 * `documentationCenter` and `requestedBy` come `null` when the center's ADM link
 * was deactivated or the user was deleted: render them with `?.name ?? '—'`.
 */
export interface LabEvaluationQueueItem extends LabEvaluation {
  patient: { id: string; name: string }
  documentationCenter: { id: string; name: string } | null
  requestedBy: { id: string; name: string } | null
}

export interface LabEvaluationDocument {
  id: string
  category: DocumentCategory
  slot: DocumentSlot
  url: string
  /** YYYY-MM-DD */
  takenOn: string
  createdBy: { id: string; name: string; email: string } | null
}

export interface LabEvaluationDetail extends LabEvaluationQueueItem {
  documents: LabEvaluationDocument[]
}
