import { useTranslation } from 'react-i18next'
import type { DocumentCategory, DocumentSlot } from '@/@types'

export const CATEGORIES: DocumentCategory[] = ['photograph', 'radiograph', 'tomography', 'scan', 'report', 'laudo']

// Uma posição por quadrado, na ordem da tela. Deve bater com PatientDocument::SLOTS_BY_CATEGORY da API.
export const SLOTS: Record<DocumentCategory, DocumentSlot[]> = {
  photograph: [
    'facial_profile',
    'facial_frontal',
    'facial_smiling',
    'intraoral_left',
    'intraoral_frontal',
    'intraoral_right',
    'occlusal_upper',
    'occlusal_lower',
    'other',
  ],
  radiograph: ['teleradiograph', 'panoramic', 'periapical', 'bitewing', 'other'],
  tomography: ['tomography_maxilla', 'tomography_mandible', 'tomography_total', 'other'],
  scan: ['occlusal_upper', 'occlusal_lower', 'scan_occlusion', 'construction_bite', 'other'],
  report: [
    'report_ortho_plan_diagnosis',
    'report_ortho_plan_treatment',
    'report_orthometric',
    'report_ortho_ceph',
    'report_ortho_face',
  ],
  laudo: ['laudo_panoramic', 'laudo_tomography', 'other'],
}

/** Posições marcadas com estrela (só fotografias). */
export const STARRED: DocumentSlot[] = [
  'intraoral_left',
  'intraoral_frontal',
  'intraoral_right',
  'occlusal_upper',
  'occlusal_lower',
]

export const ACCEPT: Record<DocumentCategory, string | undefined> = {
  photograph: 'image/*',
  radiograph: 'image/*,application/pdf',
  tomography: undefined,
  scan: undefined,
  report: undefined,
  laudo: 'image/*,application/pdf',
}

export const MAX_FILES = 50

/** Categorias que o centro só consulta. */
export const READ_ONLY: DocumentCategory[] = ['report']

export function useSlotLabel() {
  const { t } = useTranslation('patients')
  // Nem toda combinação categoria/posição existe nas chaves tipadas.
  return (category: DocumentCategory, slot: DocumentSlot) =>
    (t as unknown as (key: string) => string)(`documents.slots.${category}.${slot}`)
}
