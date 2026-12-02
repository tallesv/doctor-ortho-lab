export type DocumentCategory = 'photograph' | 'radiograph' | 'tomography' | 'scan' | 'report' | 'laudo'

export type DocumentSlot =
  | 'facial_profile'
  | 'facial_frontal'
  | 'facial_smiling'
  | 'intraoral_left'
  | 'intraoral_frontal'
  | 'intraoral_right'
  | 'occlusal_upper'
  | 'occlusal_lower'
  | 'other'
  | 'teleradiograph'
  | 'panoramic'
  | 'periapical'
  | 'bitewing'
  | 'tomography_maxilla'
  | 'tomography_mandible'
  | 'tomography_total'
  | 'scan_occlusion'
  | 'construction_bite'
  | 'report_ortho_plan_diagnosis'
  | 'report_ortho_plan_treatment'
  | 'report_orthometric'
  | 'report_ortho_ceph'
  | 'report_ortho_face'
  | 'laudo_panoramic'
  | 'laudo_tomography'

export interface PatientDocument {
  id: string
  patientId: string
  category: DocumentCategory
  slot: DocumentSlot
  url: string
  /** YYYY-MM-DD */
  takenOn: string
  createdAt: string
  createdBy: { id: string; name: string } | null
  locked: boolean
}

export interface DocumentInput {
  category: DocumentCategory
  slot: DocumentSlot
  url: string
  takenOn: string
}
