import { useState } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import Button from '@/components/Button'
import Modal from '@/components/Modal'
import { useAuth } from '@/hooks/auth'
import { useRequestLabEvaluationMutation } from '@/shared/api/LabEvaluations'
import { useUserCreditQuery } from '@/shared/api/Users/useUserCreditQuery'
import { formatDateOnly } from '@/utils/formatDateOnly'
import type { LabEvaluationDentition, LabEvaluationOpinion } from '@/@types'

const DENTITIONS: LabEvaluationDentition[] = ['permanent', 'mixed', 'deciduous']
const OPINIONS: LabEvaluationOpinion[] = ['orthodontic', 'ortho_surgical', 'orthopedic']

interface Props {
  patientId: string
  takenOn: string
  open: boolean
  onClose: () => void
}

export default function RequestEvaluation({ patientId, takenOn, open, onClose }: Props) {
  const { t } = useTranslation('patients')
  const { t: tOs } = useTranslation('serviceOrders')
  const uid = useAuth().user?.uid
  const { data: credit } = useUserCreditQuery(uid)
  const request = useRequestLabEvaluationMutation(patientId)
  const [opinion, setOpinion] = useState<LabEvaluationOpinion>('orthodontic')
  const balance = credit?.creditAmount ?? 0
  const noBalance = balance < 1

  const confirm = () =>
    request.mutate({ takenOn, dentition: 'permanent', opinion }, { onSuccess: onClose })

  return (
    <Modal open={open} onClose={onClose} title={t('evaluation.title')}>
      <div className="flex flex-col gap-4">
        <p className="text-sm text-gray-600 dark:text-gray-300">
          {t('evaluation.date', { date: formatDateOnly(takenOn) })}
        </p>

        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-medium text-gray-900 dark:text-gray-100">
            {t('evaluation.dentition')}
          </legend>
          {DENTITIONS.map((d) => (
            <label key={d} className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
              <input type="radio" name="dentition" checked={d === 'permanent'} disabled={d !== 'permanent'} readOnly />
              {tOs(`dentition.${d}`)}
              {d !== 'permanent' && <span className="text-xs">({t('evaluation.comingSoon')})</span>}
            </label>
          ))}
        </fieldset>

        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-medium text-gray-900 dark:text-gray-100">
            {t('evaluation.opinion')}
          </legend>
          {OPINIONS.map((o) => (
            <label key={o} className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
              <input type="radio" name="opinion" checked={o === opinion} onChange={() => setOpinion(o)} />
              {tOs(`opinion.${o}`)}
            </label>
          ))}
        </fieldset>

        <p className="text-sm text-gray-700 dark:text-gray-300">
          {t('evaluation.balance', { n: Math.round(balance) })}
        </p>
        {noBalance && (
          <p className="flex flex-wrap items-center gap-2 text-sm text-red-700 dark:text-red-300">
            {t('evaluation.noBalance')}
            <Link to="/centro/creditos" className="font-medium text-sky-600 hover:underline dark:text-sky-400">
              {t('evaluation.buyCredits')}
            </Link>
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('evaluation.cancel')}
          </Button>
          <Button type="button" onClick={confirm} disabled={noBalance} isLoading={request.isPending}>
            {t('evaluation.confirm')}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
