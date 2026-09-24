# Buy Credits (400-Credit Package) — Design

## Context

Documentation Centers currently have no way to add credits — the balance (`credit_amount` on the shared User model, see the 2026-09-17 credit-balance feature) only ever goes down, never up, in this app. Talles asked for a payment feature "following the same pattern and flow used in doctor-ortho," offering exactly one package: 400 credits for R$ 10.000,00 (R$25/credit).

Confirmed against the sibling `doctor-ortho` repo and its Rails backend (`doctor-ortho-api`, same backend this app already shares):

- Payment provider is **PagSeguro**. The browser loads PagSeguro's own checkout SDK (`https://assets.pagseguro.com.br/checkout-sdk-js/rc/dist/browser/pagseguro.min.js`), which exposes `window.PagSeguro.encryptCard({ publicKey, holder, number, expMonth, expYear, securityCode })` — card data is encrypted client-side and the raw PAN/CVV never reach this app's own backend.
- The frontend then calls `POST /users/:firebaseId/orders` with `{ order: { quantity, value, credit_card_name_holder, credit_card_tax_id, envirionment, card_encrypted } }`. `envirionment` (sic — a real backend typo, must be sent exactly as spelled) is `'DEV'`/`'PROD'` based on `import.meta.env.DEV`.
- Confirmed in `doctor-ortho-api/app/controllers/orders_controller.rb`: `set_user` looks up the user by `firebase_id` alone — no `user_type` check anywhere in the controller or `PagseguroService`. This endpoint already works for `documentation_center` accounts unchanged; no backend work needed.
- The backend charges via `PagseguroService`, and on a `201`/`204` PagSeguro response, saves an `Order` with `status` taken from PagSeguro's own response (`PAID`, `DECLINED`, or other PagSeguro charge statuses) — `status` is **not** client-supplied. If `status == "PAID"`, `@user.credit_amount` is incremented by `order_params[:quantity]`. The HTTP response is `201 Created` regardless of whether the charge was `PAID` or `DECLINED` — a successful HTTP response does **not** mean the payment succeeded; the caller must inspect the returned `order.status`.
- `GET /users/:firebaseId/orders` returns a flat JSON array of the user's own orders (`id, user_id, quantity, value, status, order_transaction, card_encrypted, created_at, updated_at`) — no envelope, no scoping beyond "this firebase_id's own orders."

**Security gap found, not fixed here:** `order_params[:quantity]` and `order_params[:value]` are both taken directly from the request body with no server-side price catalog — `order_params[:value]` is literally what gets sent to PagSeguro as the charge amount (`amount.value: order_params[:value].to_i * 100`). A tampered client request could charge an arbitrary amount for an arbitrary credit quantity. This is a **pre-existing backend gap**, not introduced by this feature (doctor-ortho has the exact same gap with its 3-option UI). Since this app offers only one package, the frontend hardcodes `quantity: 400, value: 10000` with no user-editable amount field — this reduces, but does not eliminate, the exposure (a tampered request via devtools/proxy is still possible). Documented as a new Open Decision in `CLAUDE.md`, matching the existing style for Open Decisions #7/#8/#13 (unscoped-endpoint trust gaps flagged but not fixed from this frontend).

Decided with Talles: **no vouchers** (doctor-ortho's discount-code UI is not ported), and scope includes **purchase + the Center's own order history**, not an admin-wide view.

## A. New types

New file `src/@types/CreditOrder.ts`:

```ts
export interface CreditOrder {
  id: string
  quantity: number
  value: number
  status: string
  orderTransaction: string | null
  createdAt: string
}

export interface CreateCreditOrderInput {
  firebaseId: string
  quantity: number
  value: number
  cardHolder: string
  cardTaxId: string
  cardEncrypted: string
}
```

Add to the barrel, `src/@types/index.ts`:

```ts
export type { CreditOrder, CreateCreditOrderInput } from './CreditOrder'
```

`status` stays a plain `string` (not a union) — PagSeguro's real charge-status vocabulary is larger than `PAID`/`DECLINED` (e.g. `AUTHORIZED`, `IN_ANALYSIS`, `CANCELED`), and this app only special-cases those two, falling back to displaying the raw value for everything else (see Section D).

## B. Data layer — `src/shared/api/CreditOrders/`

Bespoke hooks (not `createResourceHooks`) — same reasoning as `Patients`: the real endpoint's body is flat/unwrapped and the create body's field names (`credit_card_name_holder`, `envirionment`, ...) don't map from a natural camelCase input via a generic case transform.

New file `src/shared/api/CreditOrders/useCreditOrdersQuery.ts`:

```ts
import { useQuery } from '@tanstack/react-query'
import { api } from '@/client/api'
import { keysToCamelCase } from '@/shared/api/caseTransform'
import type { CreditOrder } from '@/@types'

export function useCreditOrdersQuery(firebaseId: string | undefined) {
  return useQuery({
    queryKey: ['credit-orders', firebaseId],
    queryFn: async () => {
      const data = await api<unknown>(`/users/${firebaseId}/orders`)
      return keysToCamelCase<CreditOrder[]>(data)
    },
    enabled: Boolean(firebaseId),
  })
}
```

No standalone test file — matches this codebase's established precedent for thin fetch-wrapper hooks (`useUserCreditQuery`, `usePatientsQuery`, etc. have none); exercised through the Créditos page's own tests (Section F).

New file `src/shared/api/CreditOrders/useCreateCreditOrderMutation.ts`:

```ts
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/client/api'
import { keysToCamelCase } from '@/shared/api/caseTransform'
import type { CreditOrder, CreateCreditOrderInput } from '@/@types'

// Silent — no toast. A 201 response here does not mean the payment
// succeeded (PagSeguro can decline a card on an otherwise-successful HTTP
// request); the caller inspects the returned order's `status` and decides
// its own success/error messaging. Matches the established precedent for a
// mutation whose HTTP outcome and business outcome can diverge.
export function useCreateCreditOrderMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      firebaseId,
      quantity,
      value,
      cardHolder,
      cardTaxId,
      cardEncrypted,
    }: CreateCreditOrderInput) => {
      const data = await api<unknown>(`/users/${firebaseId}/orders`, {
        method: 'POST',
        body: JSON.stringify({
          order: {
            quantity,
            value,
            credit_card_name_holder: cardHolder,
            credit_card_tax_id: cardTaxId,
            envirionment: import.meta.env.DEV ? 'DEV' : 'PROD',
            card_encrypted: cardEncrypted,
          },
        }),
      })
      return keysToCamelCase<CreditOrder>(data)
    },
    onSuccess: (_data, { firebaseId }) => {
      queryClient.invalidateQueries({ queryKey: ['user-credit', firebaseId] })
      queryClient.invalidateQueries({ queryKey: ['credit-orders', firebaseId] })
    },
  })
}
```

Invalidating `['user-credit', firebaseId]` on every resolved mutation (not just a `PAID` one) is harmless and simplest: a `DECLINED` order leaves the balance unchanged server-side, so the refetch just confirms nothing changed.

## C. PagSeguro integration — `src/utils/pagSeguro.ts`

Improvement over doctor-ortho's version (which injects the `<script>` tag as an import-time side effect — loaded on every page view whether or not a payment is ever attempted, with no gating between the script finishing its load and `encryptCard` being called): load the script lazily, once, on first actual use, and gate `encryptCard` behind that load finishing.

New file `src/utils/pagSeguro.ts`:

```ts
declare global {
  interface Window {
    PagSeguro?: {
      encryptCard: (params: {
        publicKey: string
        holder: string
        number: string
        expMonth: string
        expYear: string
        securityCode: string
      }) => Promise<{ encryptedCard?: string; hasErrors?: boolean; errors?: unknown[] }>
    }
  }
}

const PAGSEGURO_SCRIPT_SRC =
  'https://assets.pagseguro.com.br/checkout-sdk-js/rc/dist/browser/pagseguro.min.js'

let scriptPromise: Promise<void> | null = null

function loadPagSeguroScript(): Promise<void> {
  if (window.PagSeguro) return Promise.resolve()
  if (scriptPromise) return scriptPromise

  scriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = PAGSEGURO_SCRIPT_SRC
    script.onload = () => resolve()
    script.onerror = () => {
      scriptPromise = null
      reject(new Error('Failed to load the PagSeguro checkout script.'))
    }
    document.head.appendChild(script)
  })
  return scriptPromise
}

export interface CardData {
  holder: string
  number: string
  expMonth: string
  expYear: string
  securityCode: string
}

export async function encryptCardPagSeguro(cardData: CardData): Promise<string> {
  await loadPagSeguroScript()
  const result = await window.PagSeguro!.encryptCard({
    publicKey: import.meta.env.VITE_PAGSEGURO_PUBLIC_KEY,
    ...cardData,
  })
  if (!result.encryptedCard) {
    throw new Error('Failed to encrypt card data.')
  }
  return result.encryptedCard
}
```

Test-friendly: `loadPagSeguroScript` short-circuits immediately when `window.PagSeguro` is already set, so tests can stub `window.PagSeguro = { encryptCard: vi.fn() }` directly without any real script ever loading.

## D. CPF display mask — `src/utils/cpf.ts`

Recreated (a prior version was deleted 2026-08-25 once its only consumer no longer needed it — see `CLAUDE.md` Open Decision #10). Display-only mask, matching doctor-ortho's own validation depth (length check, no checksum/algorithm validation — the Zod schema in Section E does the actual validation):

```ts
export function formatCpf(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11)
  return digits
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
}
```

## E. `BuyCreditsModal` — `src/pages/Centro/Credits/BuyCreditsModal.tsx`

Single fixed package — no package-selection UI (unlike doctor-ortho's 3-option grid), no voucher field. The package is exported as a constant so the modal's summary line and the mutation payload share one source of truth:

```ts
export const CREDIT_PACKAGE = { quantity: 400, value: 10000 }
```

Zod schema (mirrors doctor-ortho's Yup schema's validation depth exactly — 16-digit card, required holder name, 11-digit CPF, month/year required, 3–4 digit CVV):

```ts
const buyCreditsSchema = z.object({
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
```

Component (full — this is the largest new file, so the plan should show it in full rather than a diff):

```tsx
import { useState } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import Modal from '@/components/Modal'
import Input from '@/components/Form/Input'
import Button from '@/components/Button'
import { useAuth } from '@/hooks/auth'
import { useCreateCreditOrderMutation } from '@/shared/api/CreditOrders/useCreateCreditOrderMutation'
import { encryptCardPagSeguro } from '@/utils/pagSeguro'
import { formatCpf } from '@/utils/cpf'

export const CREDIT_PACKAGE = { quantity: 400, value: 10000 }

const CURRENT_YEAR = new Date().getFullYear()
const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'))
const YEAR_OPTIONS = Array.from({ length: 15 }, (_, i) => String(CURRENT_YEAR + i))

const buyCreditsSchema = z.object({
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
    formState: { errors },
  } = useForm<BuyCreditsFormValues>({ resolver: zodResolver(buyCreditsSchema) })
  const createOrder = useCreateCreditOrderMutation()
  const [isEncrypting, setIsEncrypting] = useState(false)
  const [paymentError, setPaymentError] = useState(false)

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
        quantity: CREDIT_PACKAGE.quantity,
        value: CREDIT_PACKAGE.value,
        cardHolder: values.cardHolder,
        cardTaxId: values.cardTaxId,
        cardEncrypted,
      })

      if (order.status === 'DECLINED') {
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
      <p className="mb-4 text-sm text-gray-600 dark:text-gray-400">
        {CREDIT_PACKAGE.quantity} créditos — {currencyFormatter.format(CREDIT_PACKAGE.value)}
      </p>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <Controller
          name="cardNumber"
          control={control}
          render={({ field }) => (
            <Input
              label="Número do cartão"
              inputMode="numeric"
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
```

Notes:
- `user!.uid` — non-null since this page sits behind `ProtectedRoute`, same established convention as the credit-deduction flow.
- `isEncrypting` is tracked separately from `createOrder.isPending` because encryption happens *before* the mutation call — without it, the button would show as idle during the (network-bound) `encryptCard` call.
- A thrown error from `encryptCardPagSeguro` (script failed to load, or PagSeguro rejected the card locally) and a resolved `DECLINED` order both land on the same inline message — matching doctor-ortho's own single generic "something went wrong, check your card" framing for both cases, since a user has no actionable way to distinguish "your CVV is malformed" from "your bank declined this" and doesn't need to.

## F. `Créditos` page — `src/pages/Centro/Credits/`

New file `src/pages/Centro/Credits/CreditOrderStatusBadge.tsx` (mirrors `ServiceOrderStatusBadge`'s exact structure):

```tsx
import { cn } from '@/utils/cn'

const STATUS_LABELS: Record<string, string> = {
  PAID: 'Pago',
  DECLINED: 'Recusado',
}

const STATUS_BADGE_CLASSNAME: Record<string, string> = {
  PAID: 'bg-green-100 text-green-800 dark:bg-green-800 dark:text-green-200',
  DECLINED: 'bg-red-100 text-red-800 dark:bg-red-800 dark:text-red-200',
}

interface CreditOrderStatusBadgeProps {
  status: string
}

export function CreditOrderStatusBadge({ status }: CreditOrderStatusBadgeProps) {
  return (
    <span
      className={cn(
        'rounded-full px-2 py-1 text-xs font-medium',
        STATUS_BADGE_CLASSNAME[status] ??
          'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200',
      )}
    >
      {STATUS_LABELS[status] ?? status}
    </span>
  )
}
```

New file `src/pages/Centro/Credits/index.tsx`:

```tsx
import { useState } from 'react'
import { useAuth } from '@/hooks/auth'
import { useUserCreditQuery } from '@/shared/api/Users/useUserCreditQuery'
import { useCreditOrdersQuery } from '@/shared/api/CreditOrders/useCreditOrdersQuery'
import Table from '@/components/Table'
import Button from '@/components/Button'
import { formatDateTime } from '@/utils/formatDateTime'
import BuyCreditsModal from './BuyCreditsModal'
import { CreditOrderStatusBadge } from './CreditOrderStatusBadge'
import type { CreditOrder } from '@/@types'

const currencyFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export default function CentroCreditsPage() {
  const { user } = useAuth()
  const [isModalOpen, setModalOpen] = useState(false)
  const { data: userCredit, isError: isCreditError } = useUserCreditQuery(user?.uid)
  const {
    data: orders,
    isLoading: isLoadingOrders,
    isError: isOrdersError,
  } = useCreditOrdersQuery(user?.uid)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Créditos</h1>
        <Button type="button" onClick={() => setModalOpen(true)}>
          Comprar Créditos
        </Button>
      </div>

      {isCreditError ? (
        <p className="text-sm text-red-600 dark:text-red-400">
          Não foi possível carregar o saldo de créditos.
        </p>
      ) : (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
          Créditos disponíveis: <strong>{userCredit?.creditAmount ?? 0}</strong>
        </div>
      )}

      <Table<CreditOrder>
        columns={[
          {
            header: 'Data',
            cell: (order) => formatDateTime(order.createdAt),
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Quantidade',
            cell: (order) => order.quantity,
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Valor',
            cell: (order) => currencyFormatter.format(Number(order.value)),
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Status',
            cell: (order) => <CreditOrderStatusBadge status={order.status} />,
          },
        ]}
        data={orders}
        getRowKey={(order) => order.id}
        isLoading={isLoadingOrders}
        isError={isOrdersError}
        errorText="Não foi possível carregar o histórico de compras."
        emptyText="Nenhuma compra realizada ainda."
      />

      <BuyCreditsModal open={isModalOpen} onClose={() => setModalOpen(false)} />
    </div>
  )
}
```

`Number(order.value)` guards against Rails serializing its `decimal` column as a JSON string (e.g. `"10000.0"`) rather than a number.

## G. Small UX addition: link from Ordens de Serviço to Créditos

`src/pages/Centro/ServiceOrders/index.tsx` already shows the account's credit balance in a box at the top of the page (from the 2026-09-17 feature). Add a small link next to it to the new page, since that's exactly where a Center notices it's low on credits:

Change the existing balance box from:

```tsx
{userCredit && (
  <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
    Créditos disponíveis: <strong>{userCredit.creditAmount ?? 0}</strong>
  </div>
)}
```

to:

```tsx
{userCredit && (
  <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
    <span>
      Créditos disponíveis: <strong>{userCredit.creditAmount ?? 0}</strong>
    </span>
    <Link to="/centro/creditos" className="font-medium text-sky-600 hover:underline dark:text-sky-400">
      Comprar créditos
    </Link>
  </div>
)}
```

(`Link` from `react-router` — the file already imports other things from it; the plan should check the current import line and extend it rather than assume its exact contents.)

## H. Nav + routing

`src/layout/paths.ts` — add one entry to `NAV_ITEMS`, using a `CreditCard` icon (already available from `lucide-react`, which this file already imports icons from):

```ts
{ label: 'Créditos', path: '/centro/creditos', icon: CreditCard, roles: ['documentation_center'] },
```

`src/routes/index.tsx` — add one route inside the existing `documentation_center`-only `ProtectedRoute` group:

```tsx
<Route path="/centro/creditos" element={<CentroCreditsPage />} />
```

with `import CentroCreditsPage from '@/pages/Centro/Credits'` added alongside the other Centro page imports.

## I. Environment variable

Add to `.env.example`:

```
# PagSeguro checkout public key (client-side card encryption only — the raw
# card number/CVV never reach this app's own backend). Get the real value
# from PagSeguro's dashboard for the Doctor Ortho account and set it in this
# project's Vercel environment variables; never commit a real key here.
VITE_PAGSEGURO_PUBLIC_KEY=
```

## J. `CLAUDE.md` updates

Add a new Module Overview item (after item 5):

> 6. **Buying credits**: a Documentation Center can add to its account's credit balance from `/centro/creditos`, offering exactly one package — 400 credits for R$ 10.000,00 — charged via PagSeguro's browser SDK (card data encrypted client-side, raw PAN/CVV never reach this app's backend) and `POST /users/:firebaseId/orders` (same contract as the sibling `doctor-ortho` product's own credit-purchase flow; confirmed the backend endpoint has no `user_type` restriction). A `201` response does not by itself mean the charge succeeded — the returned order's `status` (`PAID`/`DECLINED`/other PagSeguro statuses) is the real signal, and only `PAID` actually increments `credit_amount` server-side. See Open Decision #14 for a real, pre-existing pricing-trust gap this flow does not fix.

Add to the Routing Groups table, updating the `/centro/*` row:

> | `/centro/*` (Service Orders, Cadastrar Ortodontista, Branches, Créditos) | DefaultLayout | Documentation Center role |

Add to Project Structure's `shared/api/` listing:

```
│   ├── Patients/          # bespoke hooks (usePatientsQuery, useCreatePatientMutation),
│   │                      # not createResourceHooks-based — the real endpoint's body is
│   │                      # flat/unwrapped, same reasoning as useCreateBranchServiceOrder
│   └── CreditOrders/      # bespoke hooks for the PagSeguro-backed buy-credits flow
```

Add a new Open Decision (#14):

> 14. **Client-supplied price and quantity on `POST /users/:firebaseId/orders`** (backend/infra, not fixable from this frontend): the backend has no server-side price catalog — `order_params[:quantity]` and `order_params[:value]` come straight from the request body, and `order_params[:value]` is literally what gets charged via PagSeguro (`PagseguroService#build_request_body`'s `charges[0].amount.value`). This predates the 2026-09-23 buy-credits feature (doctor-ortho's own 3-option purchase UI has the identical gap) — this frontend mitigates it only by not exposing an editable amount field (the one package is hardcoded to `quantity: 400, value: 10000`, never read from user input), which narrows but doesn't close the gap: a tampered request via devtools/a proxy can still submit any `quantity`/`value` pair. Needs server-side validation of `value` against a fixed price-per-credit (or a small package catalog) before charging, independent of whatever the frontend sends. Same class of problem as Open Decisions #7/#8/#13 (unscoped/untrusted-input endpoints), flagged during this feature's design rather than its review.

## Testing

- `src/utils/cpf.test.ts`: `formatCpf` — masks a full 11-digit string, truncates longer input, handles partial input mid-typing (e.g. `'123'` → `'123'`, `'1234'` → `'123.4'`).
- `src/utils/pagSeguro.test.ts`: stubs `window.PagSeguro` directly (no real script injected in jsdom) — `encryptCardPagSeguro` calls `window.PagSeguro.encryptCard` with the right `publicKey` (via `vi.stubEnv('VITE_PAGSEGURO_PUBLIC_KEY', ...)`) and card fields; throws when `encryptedCard` is missing from the result; does not append a second `<script>` tag on a second call once `window.PagSeguro` already exists.
- `src/shared/api/CreditOrders/useCreateCreditOrderMutation.test.tsx` (mirrors `useCreatePatientMutation.test.tsx`'s `renderHook` + mocked `api` pattern): posts the exact snake_case body including the hardcoded `envirionment` field; resolves with the camelCased order (including `status`); invalidates both `['user-credit', firebaseId]` and `['credit-orders', firebaseId]` on success; rejects cleanly on a non-2xx response, without a toast.
- `src/pages/Centro/Credits/BuyCreditsModal.test.tsx` (MSW + RTL, mocking `window.PagSeguro.encryptCard` and `POST /users/:firebaseId/orders`): validation errors for each field (short card number, missing holder, invalid CPF, missing month/year, bad CVV); successful submit sends the hardcoded `quantity`/`value` regardless of any prior form state; a `DECLINED` response shows the inline error and does not close the modal; an `encryptCard` rejection shows the same inline error; a `PAID` response shows the success toast and closes/resets the form.
- `src/pages/Centro/Credits/index.test.tsx` (MSW + RTL, mirroring `Centro/ServiceOrders/index.test.tsx`'s structure): shows the balance; shows the order history table with formatted date/currency and the right badge per status (`PAID`, `DECLINED`, and an unrecognized status falling back to the raw string); shows the empty-state text with no orders; shows independent error text for a failed credit-balance fetch vs. a failed orders fetch; opens `BuyCreditsModal` on button click.
- `src/pages/Centro/ServiceOrders/index.test.tsx`: one new/updated test asserting the "Comprar créditos" link's `href`.

## Non-goals

- No voucher/discount-code support (explicit decision).
- No admin-wide view of all orders across every center (explicit decision) — `GET /orders` (the unscoped, all-centers endpoint) is not used here.
- No card-brand visual preview (doctor-ortho's `react-credit-cards-2`) — decorative, cut to avoid a new dependency for this scope.
- No fix to the backend's client-supplied price/quantity trust gap — documented as Open Decision #14, not addressed here.
- No change to doctor-ortho's own credit-purchase flow.
