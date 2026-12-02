import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  useDeletePatientDocumentMutation,
  usePatientDocumentDatesQuery,
  usePatientDocumentsQuery,
  useUpdatePatientDocumentMutation,
} from '@/shared/api/PatientDocuments'
import { useCenterPatientQuery } from '@/shared/api/CenterPatients'
import { useCreateDocumentShipmentMutation, useDocumentShipmentsQuery } from '@/shared/api/DocumentShipments'
import { usePatientLabEvaluationsQuery } from '@/shared/api/LabEvaluations'
import { getCurrentLanguage } from '@/config/i18n'
import { cn } from '@/utils/cn'
import { formatDateOnly } from '@/utils/formatDateOnly'
import { todayDateOnly } from '@/utils/todayDateOnly'
import type { DocumentCategory, DocumentSlot, PatientDocument } from '@/@types'
import DocumentCard from './DocumentCard'
import RequestEvaluation from './RequestEvaluation'
import RecipientsRow, { type PendingRecipient } from './RecipientsRow'
import SlotSquare from './SlotSquare'
import { ACCEPT, CATEGORIES, MAX_FILES, READ_ONLY, SLOTS, STARRED, useSlotLabel } from './documentSlots'
import { useDocumentUpload } from './useDocumentUpload'

const dayMonth = (iso: string) =>
  new Date(iso).toLocaleDateString(getCurrentLanguage(), { day: '2-digit', month: '2-digit' })

export default function DocumentsTab({ patientId, jump }: { patientId: string; jump?: { date: string } }) {
  const { t } = useTranslation('patients')
  const { t: tCommon } = useTranslation()
  const slotLabel = useSlotLabel()
  const [category, setCategory] = useState<DocumentCategory>('photograph')
  const [selectedDate, setSelectedDate] = useState<string | null>(jump?.date ?? null)
  const [evaluationOpen, setEvaluationOpen] = useState(false)
  const [newDate, setNewDate] = useState<string | null>(null)
  // A new jump request (e.g. a notification click) selects that date again.
  // (state adjusted during render, not in an effect)
  const [lastJump, setLastJump] = useState(jump)
  if (jump !== lastJump) {
    setLastJump(jump)
    if (jump) {
      setSelectedDate(jump.date)
      setNewDate(null)
    }
  }
  // Recipients edited on the date being created, keyed by that date and kept
  // across sub-tabs (the shipment is per date). null, or another date = not
  // touched yet: the requesting dentist is proposed.
  const [pendingEdited, setPendingEdited] = useState<{ date: string; list: PendingRecipient[] } | null>(null)
  const { data, isSuccess, isError } = usePatientDocumentsQuery(patientId, category)
  const datesQuery = usePatientDocumentDatesQuery(patientId)
  const { data: patient } = useCenterPatientQuery(patientId)
  const { data: allShipments } = useDocumentShipmentsQuery(patientId)
  const evaluationsQuery = usePatientLabEvaluationsQuery(patientId)
  const createShipment = useCreateDocumentShipmentMutation(patientId)
  const { upload, busy } = useDocumentUpload(patientId)
  const update = useUpdatePatientDocumentMutation(patientId)
  const remove = useDeletePatientDocumentMutation(patientId)

  const readOnly = READ_ONLY.includes(category)
  const today = todayDateOnly()
  const ready = isSuccess && datesQuery.isSuccess
  const loadFailed = isError || datesQuery.isError
  const documents = data ?? []
  // Dates with files in ANY category, most recent first: shipments are per date,
  // so the date (and its recipients) is the same on every sub-tab.
  const dates = datesQuery.data ?? []
  // Without any date yet, the user starts directly on a new date (today).
  // Read-only sub-tabs never create a date.
  const creatingDate = readOnly ? null : (newDate ?? (ready && dates.length === 0 ? today : null))
  // The date being created has no file in any category yet: recipients added
  // to it stay pending until its first upload. Any other date ships at once.
  const isNewDate = creatingDate !== null && !dates.includes(creatingDate)
  const activeDate = creatingDate ?? (selectedDate && dates.includes(selectedDate) ? selectedDate : (dates[0] ?? null))
  // The evaluation is per date and only for a date that already has documents.
  const evaluation =
    activeDate !== null ? (evaluationsQuery.data ?? []).find((e) => e.takenOn === activeDate) : undefined
  const canRequestEvaluation =
    activeDate !== null && !isNewDate && dates.includes(activeDate) && evaluationsQuery.isSuccess && !evaluation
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
  // The requester is proposed only for a new date that ships to no one yet.
  const proposed: PendingRecipient[] =
    requester && dateShipments.length === 0 ? [{ recipient: requester, clinicId: undefined }] : []
  const pending: PendingRecipient[] = isNewDate
    ? (pendingEdited && pendingEdited.date === creatingDate ? pendingEdited.list : proposed).filter((p) => !shipped(p))
    : []
  const setPending = (list: PendingRecipient[]) => {
    if (creatingDate !== null) setPendingEdited({ date: creatingDate, list })
  }

  // The date, the date being created and its pending recipients survive the switch.
  const changeCategory = (next: DocumentCategory) => setCategory(next)

  const handleFiles = (slot: DocumentSlot) => async (files: File[]) => {
    if (files.length === 0 || activeDate === null) return
    if (files.length > MAX_FILES) {
      toast.error(t('documents.tooMany'))
      return
    }
    const ok = await upload(files, { category, slot, takenOn: activeDate })
    if (ok) {
      if (isNewDate) {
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
        {loadFailed ? (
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
              // cancelling the new date drops its pending recipients
              if (newDate !== null) setPendingEdited(null)
              setNewDate(newDate !== null ? null : today)
            }}
            className="rounded-md border border-sky-500 px-3 py-1 text-sm font-medium text-sky-600 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-gray-800"
          >
            {newDate !== null ? t('documents.cancel') : t(`documents.addNew.${category}`)}
          </button>
        )}
      </div>

      {evaluation && (
        <p className="text-sm font-medium text-emerald-700 dark:text-emerald-300">
          {evaluation.status === 'answered' && evaluation.answeredAt
            ? t('evaluation.answeredOn', { date: dayMonth(evaluation.answeredAt) })
            : t('evaluation.requestedOn', { date: dayMonth(evaluation.createdAt) })}
        </p>
      )}
      {canRequestEvaluation && activeDate !== null && (
        <div>
          <button
            type="button"
            onClick={() => setEvaluationOpen(true)}
            className="rounded-md bg-sky-500 px-3 py-1 text-sm font-semibold text-white hover:bg-sky-600"
          >
            {t('evaluation.request')}
          </button>
          <RequestEvaluation
            patientId={patientId}
            takenOn={activeDate}
            open={evaluationOpen}
            onClose={() => setEvaluationOpen(false)}
          />
        </div>
      )}

      {activeDate !== null && (
        <RecipientsRow
          patientId={patientId}
          date={activeDate}
          shipments={dateShipments}
          pending={pending}
          creating={isNewDate}
          onAddPending={(entry) => {
            const dup = pending.some(
              (p) => String(p.recipient.id) === String(entry.recipient.id) && p.clinicId === entry.clinicId,
            )
            if (!dup) setPending([...pending, entry])
          }}
          onRemovePending={(i) => setPending(pending.filter((_, idx) => idx !== i))}
        />
      )}

      {readOnly && documents.length === 0 && (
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
