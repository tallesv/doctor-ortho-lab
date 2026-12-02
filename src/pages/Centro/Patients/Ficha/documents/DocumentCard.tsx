import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { todayDateOnly } from '@/utils/todayDateOnly'
import type { DocumentCategory, DocumentSlot, PatientDocument } from '@/@types'
import { SLOTS, useSlotLabel } from './documentSlots'
import { isImageUrl } from './isImageUrl'

interface Props {
  doc: PatientDocument
  category: DocumentCategory
  readOnly: boolean
  onUpdate: (input: { id: string; slot: DocumentSlot; takenOn: string }) => void
  onDelete: (doc: PatientDocument) => void
}

const linkClass = 'text-xs font-medium text-sky-600 hover:underline dark:text-sky-400'

export default function DocumentCard({ doc, category, readOnly, onUpdate, onDelete }: Props) {
  const { t } = useTranslation('patients')
  const slotLabel = useSlotLabel()
  const [editing, setEditing] = useState(false)
  const [slot, setSlot] = useState<DocumentSlot>(doc.slot)
  const [takenOn, setTakenOn] = useState(doc.takenOn)
  const today = todayDateOnly()
  // A legacy document may sit in a slot that is no longer part of its category.
  const editableSlots = Array.from(new Set<DocumentSlot>([...SLOTS[category], 'other', doc.slot]))

  return (
    <div className="flex flex-col gap-1 rounded-md border border-gray-200 p-2 dark:border-gray-700">
      {isImageUrl(doc.url) ? (
        <a href={doc.url} target="_blank" rel="noreferrer">
          <img src={doc.url} alt={slotLabel(category, doc.slot)} className="h-24 w-full rounded object-cover" />
        </a>
      ) : (
        <a href={doc.url} target="_blank" rel="noreferrer" className={linkClass}>
          {t('documents.open')}
        </a>
      )}
      {!readOnly && !editing && (
        <div className="flex gap-3">
          <button
            type="button"
            className={linkClass}
            onClick={() => {
              setSlot(doc.slot)
              setTakenOn(doc.takenOn)
              setEditing(true)
            }}
          >
            {t('documents.edit')}
          </button>
          <button
            type="button"
            className="text-xs font-medium text-red-600 hover:underline dark:text-red-400"
            onClick={() => {
              if (window.confirm(t('documents.deleteConfirm'))) onDelete(doc)
            }}
          >
            {t('documents.delete')}
          </button>
        </div>
      )}
      {!readOnly && editing && (
        <div className="flex flex-col gap-1">
          <select
            aria-label={t('documents.position')}
            value={slot}
            onChange={(e) => setSlot(e.target.value as DocumentSlot)}
            className="rounded border border-gray-300 bg-white px-1 py-1 text-xs dark:border-gray-600 dark:bg-gray-800"
          >
            {editableSlots.map((s) => (
              <option key={s} value={s}>
                {slotLabel(category, s)}
              </option>
            ))}
          </select>
          <input
            type="date"
            aria-label={t('documents.date')}
            value={takenOn}
            max={today}
            onChange={(e) => setTakenOn(e.target.value)}
            className="rounded border border-gray-300 bg-white px-1 py-1 text-xs dark:border-gray-600 dark:bg-gray-800"
          />
          <div className="flex gap-3">
            <button
              type="button"
              className={linkClass}
              disabled={!takenOn || takenOn > today}
              onClick={() => {
                onUpdate({ id: doc.id, slot, takenOn })
                setEditing(false)
              }}
            >
              {t('documents.save')}
            </button>
            <button
              type="button"
              className={linkClass}
              onClick={() => {
                setSlot(doc.slot)
                setTakenOn(doc.takenOn)
                setEditing(false)
              }}
            >
              {t('documents.cancel')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
