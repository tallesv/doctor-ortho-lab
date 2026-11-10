import { useState } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import i18n from '@/config/i18n'
import { toast } from 'sonner'
import Cards from 'react-credit-cards-2'
import 'react-credit-cards-2/dist/es/styles-compiled.css'
import Modal from '@/components/Modal'
import Input from '@/components/Form/Input'
import Button from '@/components/Button'
import { useAuth } from '@/hooks/auth'
import { useCreateCreditOrderMutation } from '@/shared/api/CreditOrders/useCreateCreditOrderMutation'
import { useUserCreditQuery } from '@/shared/api/Users/useUserCreditQuery'
import { encryptCardPagSeguro } from '@/utils/pagSeguro'
import { formatCpf } from '@/utils/cpf'
import { formatBRL } from '@/utils/formatCurrency'

// eslint-disable-next-line react-refresh/only-export-components -- package definitions kept alongside their only consumer, per this file's own doc comment
export const CREDIT_PACKAGES = [
  { quantity: 400, value: 10000 },
  { quantity: 800, value: 20000 },
  { quantity: 1200, value: 30000 },
]

const CURRENT_YEAR = new Date().getFullYear()
const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'))
const YEAR_OPTIONS = Array.from({ length: 15 }, (_, i) => String(CURRENT_YEAR + i))

const buyCreditsSchema = z.object({
  packageQuantity: z.string().min(1, 'validation.packageRequired'),
  cardNumber: z
    .string()
    .min(1, 'validation.cardNumberRequired')
    .transform((v) => v.replace(/\s+/g, ''))
    .refine((v) => /^\d{16}$/.test(v), 'validation.cardNumberInvalid'),
  cardHolder: z.string().min(1, 'validation.cardHolderRequired'),
  cardTaxId: z
    .string()
    .min(1, 'validation.taxIdRequired')
    .transform((v) => v.replace(/\D/g, ''))
    .refine((v) => v.length === 11, 'validation.taxIdInvalid'),
  expMonth: z.string().min(1, 'validation.monthRequired'),
  expYear: z.string().min(1, 'validation.yearRequired'),
  securityCode: z.string().regex(/^\d{3,4}$/, 'validation.cvvInvalid'),
})

type BuyCreditsFormValues = z.infer<typeof buyCreditsSchema>

interface BuyCreditsModalProps {
  open: boolean
  onClose: () => void
}

function formatCardNumberDisplay(value: string): string {
  return value.replace(/\D/g, '').slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ')
}


export default function BuyCreditsModal({ open, onClose }: BuyCreditsModalProps) {
  const { t } = useTranslation('credits')
  const tError = (message?: string) => (message ? t(message as never) : undefined)
  const { user } = useAuth()
  const {
    register,
    handleSubmit,
    reset,
    control,
    watch,
    formState: { errors },
  } = useForm<BuyCreditsFormValues>({
    resolver: zodResolver(buyCreditsSchema),
    defaultValues: { packageQuantity: String(CREDIT_PACKAGES[0].quantity) },
  })
  // eslint-disable-next-line react-hooks/incompatible-library -- React Compiler can't verify this watch()'s result is used safely once it flows into the Cards preview props below.
  const watchedValues = watch()
  const createOrder = useCreateCreditOrderMutation()
  const { data: userCredit } = useUserCreditQuery(user?.uid)
  const [isEncrypting, setIsEncrypting] = useState(false)
  const [paymentError, setPaymentError] = useState(false)

  const selectedPackage =
    CREDIT_PACKAGES.find((pkg) => String(pkg.quantity) === watchedValues.packageQuantity) ??
    CREDIT_PACKAGES[0]

  // Defaults to 0 while the account's own data is still loading — this
  // mirrors doctor-ortho's own AddCreditsModal, which applies no explicit
  // loading gate either: worst case a fast double-click charges the full,
  // undiscounted (still legitimate) price rather than a wrong one.
  const discountPercentage = userCredit?.discount ?? 0
  const discountedValue =
    selectedPackage.value - (selectedPackage.value * discountPercentage) / 100

  function handleClose() {
    reset()
    setPaymentError(false)
    onClose()
  }

  async function onSubmit(values: BuyCreditsFormValues) {
    setPaymentError(false)
    try {
      setIsEncrypting(true)
      const cardEncrypted = await encryptCardPagSeguro({
        holder: values.cardHolder,
        number: values.cardNumber,
        expMonth: values.expMonth,
        expYear: values.expYear,
        securityCode: values.securityCode,
      })
      setIsEncrypting(false)

      const order = await createOrder.mutateAsync({
        firebaseId: user!.uid,
        quantity: selectedPackage.quantity,
        value: discountedValue,
        cardHolder: values.cardHolder,
        cardTaxId: values.cardTaxId,
        cardEncrypted,
      })

      if (order.status !== 'PAID') {
        setPaymentError(true)
        return
      }

      toast.success(i18n.t('credits:modal.success'))
      handleClose()
    } catch {
      setIsEncrypting(false)
      setPaymentError(true)
    }
  }

  const isSubmitting = isEncrypting || createOrder.isPending

  return (
    <Modal open={open} onClose={handleClose} title={t('buy')}>
      <fieldset className="mb-4">
        <legend className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">
          {t('modal.selectQuantity')}
        </legend>
        <div className="grid grid-cols-3 gap-2">
          {CREDIT_PACKAGES.map((pkg) => (
            <label key={pkg.quantity} className="cursor-pointer">
              <input
                type="radio"
                value={pkg.quantity}
                className="peer sr-only"
                {...register('packageQuantity')}
              />
              <span className="block rounded-lg border border-gray-300 px-2 py-2 text-center text-sm peer-checked:border-sky-500 peer-checked:ring-2 peer-checked:ring-sky-400 dark:border-gray-600">
                <span className="block font-semibold text-gray-900 dark:text-gray-100">
                  {t('modal.packageLabel', { quantity: pkg.quantity })}
                </span>
                <span className="block text-xs text-gray-600 dark:text-gray-400">
                  {formatBRL(pkg.value)}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {discountPercentage > 0 ? (
        <div className="mb-4 text-sm text-gray-600 dark:text-gray-400">
          <p>
            {t('modal.packageLine', { quantity: selectedPackage.quantity })}{' '}
            <span className="text-gray-400 line-through">
              {formatBRL(selectedPackage.value)}
            </span>
          </p>
          <p>
            {t('modal.discountLine', { percent: discountPercentage })}{' '}
            <span className="font-semibold text-gray-900 dark:text-gray-100">
              {formatBRL(discountedValue)}
            </span>
          </p>
        </div>
      ) : (
        <p className="mb-4 text-sm text-gray-600 dark:text-gray-400">
          {t('modal.packageLine', { quantity: selectedPackage.quantity })}{' '}
          {formatBRL(selectedPackage.value)}
        </p>
      )}

      <div className="mb-4">
        <Cards
          number={watchedValues.cardNumber ?? ''}
          name={watchedValues.cardHolder ?? ''}
          expiry={`${watchedValues.expMonth ?? ''}${(watchedValues.expYear ?? '').slice(-2)}`}
          cvc={watchedValues.securityCode ?? ''}
          placeholders={{ name: t('modal.cardHolderPlaceholder') }}
          locale={{ valid: t('modal.cardValid') }}
        />
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <Controller
          name="cardNumber"
          control={control}
          render={({ field }) => (
            <Input
              label={t('modal.cardNumber')}
              inputMode="numeric"
              name={field.name}
              ref={field.ref}
              onBlur={field.onBlur}
              value={formatCardNumberDisplay(field.value ?? '')}
              onChange={(e) => field.onChange(e.target.value)}
              error={tError(errors.cardNumber?.message)}
            />
          )}
        />

        <Input
          label={t('modal.cardHolder')}
          {...register('cardHolder')}
          error={tError(errors.cardHolder?.message)}
        />

        <Controller
          name="cardTaxId"
          control={control}
          render={({ field }) => (
            <Input
              label={t('modal.cardTaxId')}
              inputMode="numeric"
              name={field.name}
              ref={field.ref}
              onBlur={field.onBlur}
              value={formatCpf(field.value ?? '')}
              onChange={(e) => field.onChange(e.target.value)}
              error={tError(errors.cardTaxId?.message)}
            />
          )}
        />

        <div className="grid grid-cols-3 gap-2">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="expMonth"
              className="text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              {t('modal.month')}
            </label>
            <select
              id="expMonth"
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-sky-500 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
              {...register('expMonth')}
            >
              <option value="">--</option>
              {MONTH_OPTIONS.map((month) => (
                <option key={month} value={month}>
                  {month}
                </option>
              ))}
            </select>
            {errors.expMonth && (
              <p className="text-xs text-red-500">{tError(errors.expMonth.message)}</p>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="expYear"
              className="text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              {t('modal.year')}
            </label>
            <select
              id="expYear"
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-sky-500 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
              {...register('expYear')}
            >
              <option value="">--</option>
              {YEAR_OPTIONS.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
            {errors.expYear && <p className="text-xs text-red-500">{tError(errors.expYear.message)}</p>}
          </div>

          <Input
            label={t('modal.cvv')}
            inputMode="numeric"
            {...register('securityCode')}
            error={tError(errors.securityCode?.message)}
          />
        </div>

        {paymentError && (
          <p className="text-sm text-red-600 dark:text-red-400">
            {t('modal.paymentDeclined')}
          </p>
        )}

        <Button type="submit" isLoading={isSubmitting} className="mt-2">
          {isSubmitting ? t('modal.processing') : t('modal.confirm')}
        </Button>
      </form>
    </Modal>
  )
}
