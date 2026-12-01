import { useState } from 'react'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import Modal from '@/components/Modal'
import {
  useCreateDocumentShipmentMutation,
  useDeleteDocumentShipmentMutation,
} from '@/shared/api/DocumentShipments'
import type { DocumentShipment } from '@/@types'
import AddRecipient from './AddRecipient'

export interface PendingRecipient {
  recipient: { id: string | number; name: string; email?: string | null }
  /**
   * undefined: the API uses the record the patient already has in one of the
   * dentist's clinics, or else the personal clinic ("clínica atual do paciente").
   */
  clinicId?: string
  /** Name of the chosen clinic, for the chip. */
  clinicName?: string
}

interface Props {
  patientId: string
  date: string
  shipments: DocumentShipment[]
  pending: PendingRecipient[]
  /** True while the date has no files yet: additions stay local (pending). */
  creating: boolean
  onAddPending: (entry: PendingRecipient) => void
  onRemovePending: (index: number) => void
}

const chip =
  'inline-flex items-center gap-1 rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-800 dark:bg-gray-800 dark:text-gray-200'

export default function RecipientsRow({
  patientId,
  date,
  shipments,
  pending,
  creating,
  onAddPending,
  onRemovePending,
}: Props) {
  const { t } = useTranslation('patients')
  const create = useCreateDocumentShipmentMutation(patientId)
  const remove = useDeleteDocumentShipmentMutation(patientId)
  const [adding, setAdding] = useState(false)
  const [toRemove, setToRemove] = useState<DocumentShipment | null>(null)

  return (
    <div role="group" className="flex flex-col gap-2" aria-label={t('shipments.title')}>
      <h3 className="text-sm font-medium text-gray-900 dark:text-gray-100">{t('shipments.title')}</h3>
      <div className="flex flex-wrap items-center gap-2">
        {shipments.map((s) => (
          <span key={s.id} className={chip}>
            {`${s.recipient.name} · ${s.clinic.name}`}
            <button
              type="button"
              aria-label={`${t('shipments.remove')} ${s.recipient.name}`}
              onClick={() => setToRemove(s)}
              className="rounded-full p-0.5 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-700"
            >
              <X size={14} />
            </button>
          </span>
        ))}
        {creating &&
          pending.map((p, i) => (
            <span key={`${p.recipient.id}-${i}`} className={`${chip} border border-dashed border-gray-400`}>
              {`${p.recipient.name} · ${p.clinicName ?? t('shipments.currentClinic')}`}
              <span className="text-xs text-gray-500 dark:text-gray-400">{t('shipments.pendingTag')}</span>
              <button
                type="button"
                aria-label={`${t('shipments.remove')} ${p.recipient.name}`}
                onClick={() => onRemovePending(i)}
                className="rounded-full p-0.5 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-700"
              >
                <X size={14} />
              </button>
            </span>
          ))}
        {!adding && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="rounded-md border border-sky-500 px-3 py-1 text-sm font-medium text-sky-600 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-gray-800"
          >
            {t('shipments.add')}
          </button>
        )}
      </div>
      {creating && pending.length > 0 && (
        <p className="text-xs text-gray-500 dark:text-gray-400">{t('shipments.pending')}</p>
      )}
      {adding && (
        <AddRecipient
          busy={create.isPending}
          onCancel={() => setAdding(false)}
          onSubmit={async (recipient, clinicId, clinicName) => {
            if (creating) {
              onAddPending({ recipient, clinicId, clinicName })
              setAdding(false)
              return
            }
            try {
              await create.mutateAsync({ takenOn: date, recipientId: String(recipient.id), clinicId })
              setAdding(false)
            } catch {
              /* the mutation already toasted */
            }
          }}
        />
      )}
      <Modal open={toRemove !== null} onClose={() => setToRemove(null)} title={t('shipments.remove')}>
        <p className="text-sm text-gray-700 dark:text-gray-300">
          {t('shipments.removeConfirm', { name: toRemove?.recipient.name ?? '' })}
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setToRemove(null)}
            className="rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-700 dark:border-gray-600 dark:text-gray-300"
          >
            {t('shipments.cancel')}
          </button>
          <button
            type="button"
            onClick={() => {
              if (toRemove) remove.mutate(toRemove.id)
              setToRemove(null)
            }}
            className="rounded-md bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-700"
          >
            {t('shipments.confirmRemove')}
          </button>
        </div>
      </Modal>
    </div>
  )
}
