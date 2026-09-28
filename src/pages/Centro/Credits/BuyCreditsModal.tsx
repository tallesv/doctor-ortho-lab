import { useState } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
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
  packageQuantity: z.string().min(1, 'Selecione a quantidade de créditos.'),
  cardNumber: z
    .string()
    .min(1, 'Digite o número do cartão.')
    .transform((v) => v.replace(/\s+/g, ''))
    .refine((v) => /^\d{16}$/.test(v), 'Cartão inválido.'),
  cardHolder: z.string().min(1, 'Digite o nome no cartão.'),
  cardTaxId: z
    .string()
    .min(1, 'Por favor insira o CPF do titular do cartão de crédito.')
    .transform((v) => v.replace(/\D/g, ''))
    .refine((v) => v.length === 11, 'CPF incorreto.'),
  expMonth: z.string().min(1, 'Selecione o mês de expiração.'),
  expYear: z.string().min(1, 'Selecione o ano de expiração.'),
  securityCode: z.string().regex(/^\d{3,4}$/, 'CVV inválido.'),
})

type BuyCreditsFormValues = z.infer<typeof buyCreditsSchema>

interface BuyCreditsModalProps {
  open: boolean
  onClose: () => void
}

function formatCardNumberDisplay(value: string): string {
  return value.replace(/\D/g, '').slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ')
}

const currencyFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export default function BuyCreditsModal({ open, onClose }: BuyCreditsModalProps) {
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

      toast.success('Créditos adicionados com sucesso!')
      handleClose()
    } catch {
      setIsEncrypting(false)
      setPaymentError(true)
    }
  }

  const isSubmitting = isEncrypting || createOrder.isPending

  return (
    <Modal open={open} onClose={handleClose} title="Comprar Créditos">
      <fieldset className="mb-4">
        <legend className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">
          Selecione a quantidade de créditos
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
                  {pkg.quantity} créditos
                </span>
                <span className="block text-xs text-gray-600 dark:text-gray-400">
                  {currencyFormatter.format(pkg.value)}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {discountPercentage > 0 ? (
        <div className="mb-4 text-sm text-gray-600 dark:text-gray-400">
          <p>
            {selectedPackage.quantity} créditos —{' '}
            <span className="text-gray-400 line-through">
              {currencyFormatter.format(selectedPackage.value)}
            </span>
          </p>
          <p>
            Desconto de {discountPercentage}% aplicado — total:{' '}
            <span className="font-semibold text-gray-900 dark:text-gray-100">
              {currencyFormatter.format(discountedValue)}
            </span>
          </p>
        </div>
      ) : (
        <p className="mb-4 text-sm text-gray-600 dark:text-gray-400">
          {selectedPackage.quantity} créditos — {currencyFormatter.format(selectedPackage.value)}
        </p>
      )}

      <div className="mb-4">
        <Cards
          number={watchedValues.cardNumber ?? ''}
          name={watchedValues.cardHolder ?? ''}
          expiry={`${watchedValues.expMonth ?? ''}${(watchedValues.expYear ?? '').slice(-2)}`}
          cvc={watchedValues.securityCode ?? ''}
          placeholders={{ name: 'NOME COMPLETO' }}
        />
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <Controller
          name="cardNumber"
          control={control}
          render={({ field }) => (
            <Input
              label="Número do cartão"
              inputMode="numeric"
              name={field.name}
              ref={field.ref}
              onBlur={field.onBlur}
              value={formatCardNumberDisplay(field.value ?? '')}
              onChange={(e) => field.onChange(e.target.value)}
              error={errors.cardNumber?.message}
            />
          )}
        />

        <Input
          label="Nome no cartão"
          {...register('cardHolder')}
          error={errors.cardHolder?.message}
        />

        <Controller
          name="cardTaxId"
          control={control}
          render={({ field }) => (
            <Input
              label="CPF do titular do cartão"
              inputMode="numeric"
              name={field.name}
              ref={field.ref}
              onBlur={field.onBlur}
              value={formatCpf(field.value ?? '')}
              onChange={(e) => field.onChange(e.target.value)}
              error={errors.cardTaxId?.message}
            />
          )}
        />

        <div className="grid grid-cols-3 gap-2">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="expMonth"
              className="text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Mês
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
              <p className="text-xs text-red-500">{errors.expMonth.message}</p>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="expYear"
              className="text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Ano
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
            {errors.expYear && <p className="text-xs text-red-500">{errors.expYear.message}</p>}
          </div>

          <Input
            label="CVV"
            inputMode="numeric"
            {...register('securityCode')}
            error={errors.securityCode?.message}
          />
        </div>

        {paymentError && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Pagamento recusado. Verifique os dados do cartão e tente novamente.
          </p>
        )}

        <Button type="submit" isLoading={isSubmitting} className="mt-2">
          {isSubmitting ? 'Processando...' : 'Confirmar compra'}
        </Button>
      </form>
    </Modal>
  )
}
