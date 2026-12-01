import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  useDeletePatientDocumentMutation,
  usePatientDocumentsQuery,
  useUpdatePatientDocumentMutation,
} from '@/shared/api/PatientDocuments'
import { useCenterPatientQuery } from '@/shared/api/CenterPatients'
import { useCreateDocumentShipmentMutation, useDocumentShipmentsQuery } from '@/shared/api/DocumentShipments'
import { cn } from '@/utils/cn'
import { formatDateOnly } from '@/utils/formatDateOnly'
import { todayDateOnly } from '@/utils/todayDateOnly'
import type { DocumentCategory, DocumentSlot, PatientDocument } from '@/@types'
import DocumentCard from './DocumentCard'
import RecipientsRow, { type PendingRecipient } from './RecipientsRow'
import SlotSquare from './SlotSquare'
import { ACCEPT, CATEGORIES, MAX_FILES, READ_ONLY, SLOTS, STARRED, useSlotLabel } from './documentSlots'
import { useDocumentUpload } from './useDocumentUpload'

export default function DocumentsTab({ patientId }: { patientId: string }) {
  const { t } = useTranslation('patients')
  const { t: tCommon } = useTranslation()
  const slotLabel = useSlotLabel()
  const [category, setCategory] = useState<DocumentCategory>('photograph')
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [newDate, setNewDate] = useState<string | null>(null)
  // null = not touched yet: the requesting dentist is proposed.
  const [pendingEdited, setPendingEdited] = useState<PendingRecipient[] | null>(null)
  const { data, isSuccess, isError } = usePatientDocumentsQuery(patientId, category)
  const { data: patient } = useCenterPatientQuery(patientId)
  const { data: allShipments } = useDocumentShipmentsQuery(patientId)
  const createShipment = useCreateDocumentShipmentMutation(patientId)
  const { upload, busy } = useDocumentUpload(patientId)
  const update = useUpdatePatientDocumentMutation(patientId)
  const remove = useDeletePatientDocumentMutation(patientId)

  const readOnly = READ_ONLY.includes(category)
  const today = todayDateOnly()
  const ready = isSuccess
  const documents = data ?? []
  const dates = Array.from(new Set(documents.map((d) => d.takenOn)))
    .sort()
    .reverse()
  // Without any date yet, the user starts directly on a new date (today).
  const creatingDate = newDate ?? (ready && dates.length === 0 && !readOnly ? today : null)
  const activeDate = creatingDate ?? (selectedDate && dates.includes(selectedDate) ? selectedDate : (dates[0] ?? null))
  const future = activeDate !== null && activeDate > today
  const ofDate = documents.filter((d) => d.takenOn === activeDate)
  const slots = SLOTS[category]
  const others = ofDate.filter((d) => !slots.includes(d.slot))

  const requester = patient?.requestingDentist ?? null
  const dateShipments = (allShipments ?? []).filter((s) => s.takenOn === activeDate)
  // A pending recipient that the date already ships to (same dentist, and same
  // clinic when one was chosen) is neither shown nor created.
  const shipped = (p: PendingRecipient) =>
    dateShipments.some(
      (s) => String(s.recipient.id) === String(p.recipient.id) && (p.clinicId === undefined || s.clinic.id === p.clinicId),
    )
  const pending: PendingRecipient[] = (
    pendingEdited ?? (requester ? [{ recipient: requester, clinicId: undefined }] : [])
  ).filter((p) => !shipped(p))

  const changeCategory = (next: DocumentCategory) => {
    setCategory(next)
    setPendingEdited(null)
    setSelectedDate(null)
    setNewDate(null)
  }

  const handleFiles = (slot: DocumentSlot) => async (files: File[]) => {
    if (files.length === 0 || activeDate === null) return
    if (files.length > MAX_FILES) {
      toast.error(t('documents.tooMany'))
      return
    }
    const ok = await upload(files, { category, slot, takenOn: activeDate })
    if (ok) {
      if (creatingDate !== null) {
        // The date now exists: turn each pending recipient into a shipment.
        // Failures are toasted by the mutation and never undo the upload.
        for (const p of pending) {
          try {
            await createShipment.mutateAsync({
              takenOn: activeDate,
              recipientId: String(p.recipient.id),
              clinicId: p.clinicId,
            })
          } catch {
            /* already toasted */
          }
        }
        setPendingEdited(null)
      }
      // Leave "new date" mode and stay on the date just uploaded to.
      setSelectedDate(activeDate)
      setNewDate(null)
    }
  }

  const cards = (docs: PatientDocument[]) =>
    docs.map((doc) => (
      <DocumentCard
        key={doc.id}
        doc={doc}
        category={category}
        readOnly={readOnly}
        onUpdate={(input) => update.mutate(input)}
        onDelete={(d) => remove.mutate(d)}
      />
    ))

  const tabs = (
    <div role="tablist" aria-label={t('record.tabs.documentation')} className="flex flex-wrap gap-1">
      {CATEGORIES.map((c) => (
        <button
          key={c}
          type="button"
          role="tab"
          aria-selected={c === category}
          onClick={() => changeCategory(c)}
          className={cn(
            'rounded-full px-3 py-1 text-sm',
            c === category
              ? 'bg-sky-500 font-semibold text-white'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300',
          )}
        >
          {t(`documents.categories.${c}`)}
        </button>
      ))}
    </div>
  )

  if (!ready) {
    return (
      <div className="flex flex-col gap-4">
        {tabs}
        {isError ? (
          <p className="text-sm text-red-700 dark:text-red-300">{t('documents.loadError')}</p>
        ) : (
          <p role="status" className="text-sm text-gray-500 dark:text-gray-400">
            {tCommon('loadingStatus')}…
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {tabs}

      <div className="flex flex-wrap items-end gap-3">
        {creatingDate !== null ? (
          <label className="flex flex-col gap-1 text-sm text-gray-700 dark:text-gray-300">
            {t('documents.newDate')}
            <input
              type="date"
              value={creatingDate}
              max={today}
              onChange={(e) => setNewDate(e.target.value)}
              className="rounded border border-gray-300 bg-white px-2 py-1 dark:border-gray-600 dark:bg-gray-800"
            />
          </label>
        ) : dates.length > 0 ? (
          <label className="flex flex-col gap-1 text-sm text-gray-700 dark:text-gray-300">
            {t('documents.dateLabel')}
            <select
              value={activeDate ?? ''}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="rounded border border-gray-300 bg-white px-2 py-1 dark:border-gray-600 dark:bg-gray-800"
            >
              {dates.map((d) => (
                <option key={d} value={d}>
                  {formatDateOnly(d)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {!readOnly && (
          <button
            type="button"
            onClick={() => {
              setPendingEdited(null)
              setNewDate(newDate !== null ? null : today)
            }}
            className="rounded-md border border-sky-500 px-3 py-1 text-sm font-medium text-sky-600 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-gray-800"
          >
            {newDate !== null ? t('documents.cancel') : t(`documents.addNew.${category}`)}
          </button>
        )}
      </div>

      {activeDate !== null && (
        <RecipientsRow
          patientId={patientId}
          date={activeDate}
          shipments={dateShipments}
          pending={pending}
          creating={creatingDate !== null}
          onAddPending={(entry) => {
            const dup = pending.some(
              (p) => String(p.recipient.id) === String(entry.recipient.id) && p.clinicId === entry.clinicId,
            )
            if (!dup) setPendingEdited([...pending, entry])
          }}
          onRemovePending={(i) => setPendingEdited(pending.filter((_, idx) => idx !== i))}
        />
      )}

      {readOnly && dates.length === 0 && (
        <p className="text-sm text-gray-500 dark:text-gray-400">{t('documents.empty')}</p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {slots.map((slot) => {
          const docs = ofDate.filter((d) => d.slot === slot)
          return (
            <SlotSquare
              key={slot}
              label={slotLabel(category, slot)}
              starred={category === 'photograph' && STARRED.includes(slot)}
              hasFiles={docs.length > 0}
              readOnly={readOnly}
              disabled={activeDate === null || future}
              busy={busy}
              accept={ACCEPT[category]}
              onFiles={handleFiles(slot)}
            >
              {cards(docs)}
            </SlotSquare>
          )
        })}
      </div>

      {others.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-medium text-gray-900 dark:text-gray-100">{t('documents.others')}</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{cards(others)}</div>
        </section>
      )}
    </div>
  )
}
