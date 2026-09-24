# Buy Credits (400-Credit Package) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a Documentation Center buy the one available credit package (400 credits for R$ 10.000,00) via PagSeguro, from a new `/centro/creditos` page that also shows the account's purchase history.

**Architecture:** Same contract as the sibling `doctor-ortho` product's own credit-purchase flow — PagSeguro's browser SDK encrypts card data client-side, then `POST /users/:firebaseId/orders` sends the encrypted card plus a hardcoded `quantity`/`value` (no user-editable amount, since there's only one package). The backend's `201` response does not by itself mean the charge succeeded — the returned `status` field (`PAID`/`DECLINED`/other) is the real signal, inspected client-side. Two deliberate improvements over doctor-ortho: the PagSeguro script loads lazily on first use (not as an import-time side effect) and is gated so `encryptCard` can't race an in-flight load.

**Tech Stack:** React + TypeScript, TanStack Query, Zod/React Hook Form, Vitest + Testing Library + MSW.

**Spec:** `docs/superpowers/specs/2026-09-23-buy-credits-design.md`

## Global Constraints

- `quantity: 400` and `value: 10000` are hardcoded constants, never read from user input anywhere in the submit path.
- `envirionment` (the misspelling is a real, load-bearing backend field name) is sent exactly as spelled, valued `import.meta.env.DEV ? 'DEV' : 'PROD'`.
- The PagSeguro script (`https://assets.pagseguro.com.br/checkout-sdk-js/rc/dist/browser/pagseguro.min.js`) loads lazily on first call to `encryptCardPagSeguro`, not as a side effect of importing any module.
- `useCreateCreditOrderMutation` is silent (no toast) — a resolved mutation can still represent a declined payment; the caller (the modal) decides messaging from the returned `status`.
- All new user-facing strings are Brazilian Portuguese.
- No voucher/discount-code UI, no admin-wide orders view, no card-brand visual preview library — all explicit non-goals in the spec.

---

### Task 1: Foundations — types, CPF mask, PagSeguro loader

**Files:**
- Create: `src/@types/CreditOrder.ts`
- Modify: `src/@types/index.ts`
- Create: `src/utils/cpf.ts`
- Create: `src/utils/cpf.test.ts`
- Create: `src/utils/pagSeguro.ts`
- Create: `src/utils/pagSeguro.test.ts`

**Interfaces:**
- Produces: `CreditOrder { id, quantity, value, status, orderTransaction, createdAt }`, `CreateCreditOrderInput { firebaseId, quantity, value, cardHolder, cardTaxId, cardEncrypted }` (both exported from `@/@types`).
- Produces: `formatCpf(value: string): string`.
- Produces: `encryptCardPagSeguro(cardData: { holder, number, expMonth, expYear, securityCode }): Promise<string>` (resolves to the encrypted card string, throws on failure).

- [ ] **Step 1: Write the failing CPF mask tests**

Create `src/utils/cpf.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { formatCpf } from './cpf'

describe('formatCpf', () => {
  it('formats a full 11-digit CPF with dots and a dash', () => {
    expect(formatCpf('12345678901')).toBe('123.456.789-01')
  })

  it('strips non-digit characters before formatting', () => {
    expect(formatCpf('123.456.789-01')).toBe('123.456.789-01')
  })

  it('formats partial input as the user types', () => {
    expect(formatCpf('123')).toBe('123')
    expect(formatCpf('1234')).toBe('123.4')
    expect(formatCpf('123456789')).toBe('123.456.789')
  })

  it('truncates input longer than 11 digits', () => {
    expect(formatCpf('123456789012345')).toBe('123.456.789-01')
  })

  it('returns an empty string for empty input', () => {
    expect(formatCpf('')).toBe('')
  })
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run src/utils/cpf.test.ts`
Expected: FAIL — `Failed to resolve import "./cpf"`.

- [ ] **Step 3: Implement `formatCpf`**

Create `src/utils/cpf.ts`:

```ts
export function formatCpf(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11)
  return digits
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
}
```

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run src/utils/cpf.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Write the failing PagSeguro loader tests**

Create `src/utils/pagSeguro.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { encryptCardPagSeguro } from './pagSeguro'

const VALID_CARD = {
  holder: 'Maria Silva',
  number: '1234567890123456',
  expMonth: '01',
  expYear: '2030',
  securityCode: '123',
}

describe('encryptCardPagSeguro', () => {
  beforeEach(() => {
    document.head.querySelectorAll('script[src*="pagseguro"]').forEach((script) => script.remove())
    delete (window as { PagSeguro?: unknown }).PagSeguro
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('encrypts card data using window.PagSeguro once it is already available, with the configured public key', async () => {
    vi.stubEnv('VITE_PAGSEGURO_PUBLIC_KEY', 'test-public-key')
    const encryptCard = vi.fn().mockResolvedValue({ encryptedCard: 'encrypted-value' })
    window.PagSeguro = { encryptCard }

    const result = await encryptCardPagSeguro(VALID_CARD)

    expect(result).toBe('encrypted-value')
    expect(encryptCard).toHaveBeenCalledWith({
      publicKey: 'test-public-key',
      ...VALID_CARD,
    })
  })

  it('does not inject a script tag when window.PagSeguro is already set', async () => {
    window.PagSeguro = { encryptCard: vi.fn().mockResolvedValue({ encryptedCard: 'x' }) }

    await encryptCardPagSeguro(VALID_CARD)

    expect(document.head.querySelectorAll('script[src*="pagseguro"]')).toHaveLength(0)
  })

  it('throws when PagSeguro does not return an encrypted card', async () => {
    window.PagSeguro = {
      encryptCard: vi.fn().mockResolvedValue({ hasErrors: true, errors: ['invalid'] }),
    }

    await expect(encryptCardPagSeguro(VALID_CARD)).rejects.toThrow(
      'Failed to encrypt card data.',
    )
  })

  it('loads the PagSeguro script before encrypting when window.PagSeguro is not yet set', async () => {
    const encryptCard = vi.fn().mockResolvedValue({ encryptedCard: 'encrypted-value' })

    const resultPromise = encryptCardPagSeguro(VALID_CARD)

    const script = document.head.querySelector('script[src*="pagseguro"]')
    expect(script).not.toBeNull()

    // Simulate the SDK attaching itself to `window` and the script finishing
    // its load, the same order a real browser load produces — this is the
    // race `encryptCardPagSeguro` must not lose.
    window.PagSeguro = { encryptCard }
    script!.dispatchEvent(new Event('load'))

    const result = await resultPromise
    expect(result).toBe('encrypted-value')
  })

  it('rejects when the PagSeguro script fails to load', async () => {
    const resultPromise = encryptCardPagSeguro(VALID_CARD)

    const script = document.head.querySelector('script[src*="pagseguro"]')
    script!.dispatchEvent(new Event('error'))

    await expect(resultPromise).rejects.toThrow('Failed to load the PagSeguro checkout script.')
  })
})
```

- [ ] **Step 6: Run it to verify it fails**

Run: `npx vitest run src/utils/pagSeguro.test.ts`
Expected: FAIL — `Failed to resolve import "./pagSeguro"`.

- [ ] **Step 7: Implement the PagSeguro loader**

Create `src/utils/pagSeguro.ts`:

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

// Loaded lazily, on first actual use — not as a side effect of importing
// this module. doctor-ortho's own version injects the script unconditionally
// at import time (so it loads on every page view whether a payment is ever
// attempted or not) and has no promise gating `encryptCard` against the
// script still being in flight; both are fixed here.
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

- [ ] **Step 8: Run it to verify it passes**

Run: `npx vitest run src/utils/pagSeguro.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 9: Add the `CreditOrder` types**

Create `src/@types/CreditOrder.ts`:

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

In `src/@types/index.ts`, add this line after the `RealPatient` export:

```ts
export type { CreditOrder, CreateCreditOrderInput } from './CreditOrder'
```

- [ ] **Step 10: Type-check**

Run: `npx tsc -b --noEmit`
Expected: no errors (these types have no consumers yet).

- [ ] **Step 11: Lint, then commit**

```bash
npm run lint
git add src/@types/CreditOrder.ts src/@types/index.ts src/utils/cpf.ts src/utils/cpf.test.ts src/utils/pagSeguro.ts src/utils/pagSeguro.test.ts
git commit -m "feat: add credit-order types, CPF mask, and lazy PagSeguro loader"
```

---

### Task 2: Data layer — `src/shared/api/CreditOrders/`

**Files:**
- Create: `src/shared/api/CreditOrders/useCreditOrdersQuery.ts`
- Create: `src/shared/api/CreditOrders/useCreateCreditOrderMutation.ts`
- Create: `src/shared/api/CreditOrders/useCreateCreditOrderMutation.test.tsx`

**Interfaces:**
- Consumes: `CreditOrder`, `CreateCreditOrderInput` (Task 1).
- Produces: `useCreditOrdersQuery(firebaseId: string | undefined)` — TanStack Query hook, `data: CreditOrder[] | undefined`. `useCreateCreditOrderMutation()` — TanStack Mutation hook, `mutateAsync(input: CreateCreditOrderInput): Promise<CreditOrder>`.

`useCreditOrdersQuery` gets no standalone test file — matches this codebase's established precedent for thin fetch-wrapper hooks (`useUserCreditQuery`, `usePatientsQuery` have none); it's exercised through the Créditos page's tests in Task 4.

- [ ] **Step 1: Write the failing test for the mutation**

Create `src/shared/api/CreditOrders/useCreateCreditOrderMutation.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useCreateCreditOrderMutation } from './useCreateCreditOrderMutation'
import { api } from '@/client/api'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/client/api')

const mockedApi = vi.mocked(api)

const RAW_ORDER = {
  id: 501,
  quantity: 400,
  value: '10000.0',
  status: 'PAID',
  order_transaction: 'txn-1',
  created_at: '2026-09-23T00:00:00.000Z',
  updated_at: '2026-09-23T00:00:00.000Z',
}

const INPUT = {
  firebaseId: 'firebase_centro_1',
  quantity: 400,
  value: 10000,
  cardHolder: 'Maria Silva',
  cardTaxId: '12345678901',
  cardEncrypted: 'encrypted-value',
}

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
  return { Wrapper, invalidateSpy }
}

describe('useCreateCreditOrderMutation', () => {
  beforeEach(() => {
    mockedApi.mockReset()
  })

  it('posts the exact snake_case order body to /users/:firebaseId/orders', async () => {
    mockedApi.mockResolvedValue(RAW_ORDER)
    const { Wrapper } = createWrapper()

    const { result } = renderHook(() => useCreateCreditOrderMutation(), { wrapper: Wrapper })

    result.current.mutate(INPUT)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(mockedApi).toHaveBeenCalledWith('/users/firebase_centro_1/orders', {
      method: 'POST',
      body: JSON.stringify({
        order: {
          quantity: 400,
          value: 10000,
          credit_card_name_holder: 'Maria Silva',
          credit_card_tax_id: '12345678901',
          // Vitest's default import.meta.env.DEV is `true`, matching this
          // hook's `import.meta.env.DEV ? 'DEV' : 'PROD'` in a real dev build.
          envirionment: 'DEV',
          card_encrypted: 'encrypted-value',
        },
      }),
    })
  })

  it('resolves with the camelCased order, including status', async () => {
    mockedApi.mockResolvedValue({ ...RAW_ORDER, status: 'DECLINED', order_transaction: null })
    const { Wrapper } = createWrapper()

    const { result } = renderHook(() => useCreateCreditOrderMutation(), { wrapper: Wrapper })

    result.current.mutate(INPUT)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data).toEqual({
      id: '501',
      quantity: 400,
      value: '10000.0',
      status: 'DECLINED',
      orderTransaction: null,
      createdAt: '2026-09-23T00:00:00.000Z',
      updatedAt: '2026-09-23T00:00:00.000Z',
    })
  })

  it('invalidates the user-credit and credit-orders queries for that firebaseId on success', async () => {
    mockedApi.mockResolvedValue(RAW_ORDER)
    const { Wrapper, invalidateSpy } = createWrapper()

    const { result } = renderHook(() => useCreateCreditOrderMutation(), { wrapper: Wrapper })

    result.current.mutate(INPUT)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['user-credit', 'firebase_centro_1'] })
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ['credit-orders', 'firebase_centro_1'],
    })
  })

  it('rejects when the request fails, without a toast', async () => {
    mockedApi.mockRejectedValue(new Error('failed'))
    const { Wrapper } = createWrapper()

    const { result } = renderHook(() => useCreateCreditOrderMutation(), { wrapper: Wrapper })

    result.current.mutate(INPUT)

    await waitFor(() => expect(result.current.isError).toBe(true))
  })
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run src/shared/api/CreditOrders/useCreateCreditOrderMutation.test.tsx`
Expected: FAIL — `Failed to resolve import "./useCreateCreditOrderMutation"`.

- [ ] **Step 3: Implement the query hook**

Create `src/shared/api/CreditOrders/useCreditOrdersQuery.ts`:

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

- [ ] **Step 4: Implement the mutation hook**

Create `src/shared/api/CreditOrders/useCreateCreditOrderMutation.ts`:

```ts
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/client/api'
import { keysToCamelCase } from '@/shared/api/caseTransform'
import type { CreditOrder, CreateCreditOrderInput } from '@/@types'

// Silent — no toast. A 201 response here does not mean the payment
// succeeded (PagSeguro can decline a card on an otherwise-successful HTTP
// request); the caller inspects the returned order's `status` and owns its
// own success/error messaging.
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

- [ ] **Step 5: Run the test to verify it passes**

Run: `npx vitest run src/shared/api/CreditOrders/useCreateCreditOrderMutation.test.tsx`
Expected: PASS (4 tests).

- [ ] **Step 6: Type-check and lint, then commit**

```bash
npx tsc -b --noEmit
npm run lint
git add src/shared/api/CreditOrders/
git commit -m "feat: add useCreditOrdersQuery and useCreateCreditOrderMutation hooks"
```

---

### Task 3: `BuyCreditsModal`

**Files:**
- Create: `src/pages/Centro/Credits/BuyCreditsModal.tsx`
- Create: `src/pages/Centro/Credits/BuyCreditsModal.test.tsx`

**Interfaces:**
- Consumes: `useCreateCreditOrderMutation` (Task 2), `encryptCardPagSeguro` (Task 1), `formatCpf` (Task 1).
- Produces: `BuyCreditsModal({ open, onClose }: { open: boolean; onClose: () => void })`, and the exported constant `CREDIT_PACKAGE = { quantity: 400, value: 10000 }` (consumed nowhere else — the page shows its own copy of the summary via the balance box, not this constant — but exporting it keeps the package definition in one place for anyone reading this file).

- [ ] **Step 1: Write the failing tests**

Create `src/pages/Centro/Credits/BuyCreditsModal.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import BuyCreditsModal from './BuyCreditsModal'
import { useAuth } from '@/hooks/auth'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

function rawOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: 501,
    quantity: 400,
    value: '10000.0',
    status: 'PAID',
    order_transaction: 'txn-1',
    created_at: '2026-09-23T00:00:00.000Z',
    updated_at: '2026-09-23T00:00:00.000Z',
    ...overrides,
  }
}

const server = setupServer(http.post('*/users/:firebaseId/orders', () => HttpResponse.json(rawOrder())))

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  delete (window as { PagSeguro?: unknown }).PagSeguro
})
afterAll(() => server.close())

function renderModal(onClose = vi.fn()) {
  mockedUseAuth.mockReturnValue({
    user: { uid: 'firebase_centro_1' } as never,
    role: 'documentation_center',
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <BuyCreditsModal open onClose={onClose} />
    </QueryClientProvider>,
  )
}

async function fillValidCard(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Número do cartão'), '1234567890123456')
  await user.type(screen.getByLabelText('Nome no cartão'), 'Maria Silva')
  await user.type(screen.getByLabelText('CPF do titular do cartão'), '12345678901')
  await user.selectOptions(screen.getByLabelText('Mês'), '01')
  await user.selectOptions(screen.getByLabelText('Ano'), String(new Date().getFullYear()))
  await user.type(screen.getByLabelText('CVV'), '123')
}

describe('BuyCreditsModal', () => {
  beforeEach(() => {
    window.PagSeguro = {
      encryptCard: vi.fn().mockResolvedValue({ encryptedCard: 'encrypted-value' }),
    }
  })

  it('shows the fixed package summary', () => {
    renderModal()
    // Intl.NumberFormat('pt-BR', { currency: 'BRL' }) inserts a NON-BREAKING
    // space ( ) between "R$" and the amount, not a regular space —
    // verified via `node -e "..."` against this exact formatter/locale.
    expect(screen.getByText('400 créditos — R$ 10.000,00')).toBeInTheDocument()
  })

  it('shows a validation error for a short card number', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.type(screen.getByLabelText('Número do cartão'), '1234')
    await user.click(screen.getByRole('button', { name: 'Confirmar compra' }))

    expect(await screen.findByText('Cartão inválido.')).toBeInTheDocument()
  })

  it('shows a validation error when the cardholder name is missing', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.click(screen.getByRole('button', { name: 'Confirmar compra' }))

    expect(await screen.findByText('Digite o nome no cartão.')).toBeInTheDocument()
  })

  it('shows a validation error for an invalid CPF', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.type(screen.getByLabelText('CPF do titular do cartão'), '123')
    await user.click(screen.getByRole('button', { name: 'Confirmar compra' }))

    expect(await screen.findByText('CPF incorreto.')).toBeInTheDocument()
  })

  it('shows a validation error for an invalid CVV', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.type(screen.getByLabelText('CVV'), '12')
    await user.click(screen.getByRole('button', { name: 'Confirmar compra' }))

    expect(await screen.findByText('CVV inválido.')).toBeInTheDocument()
  })

  it('sends the hardcoded quantity and value regardless of form state', async () => {
    const user = userEvent.setup()
    let capturedBody: { order?: { quantity: number; value: number } } | null = null
    server.use(
      http.post('*/users/:firebaseId/orders', async ({ request }) => {
        capturedBody = (await request.json()) as typeof capturedBody
        return HttpResponse.json(rawOrder())
      }),
    )
    renderModal()

    await fillValidCard(user)
    await user.click(screen.getByRole('button', { name: 'Confirmar compra' }))

    await waitFor(() =>
      expect(capturedBody).toMatchObject({ order: { quantity: 400, value: 10000 } }),
    )
  })

  it('closes the modal when the order is PAID', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    renderModal(onClose)

    await fillValidCard(user)
    await user.click(screen.getByRole('button', { name: 'Confirmar compra' }))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('shows an inline error and does not close when the order is DECLINED', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    server.use(
      http.post('*/users/:firebaseId/orders', () =>
        HttpResponse.json(rawOrder({ status: 'DECLINED' })),
      ),
    )
    renderModal(onClose)

    await fillValidCard(user)
    await user.click(screen.getByRole('button', { name: 'Confirmar compra' }))

    expect(
      await screen.findByText(
        'Pagamento recusado. Verifique os dados do cartão e tente novamente.',
      ),
    ).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('shows the same inline error when card encryption fails, and does not create an order', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    let orderCreateCalled = false
    server.use(
      http.post('*/users/:firebaseId/orders', () => {
        orderCreateCalled = true
        return HttpResponse.json(rawOrder())
      }),
    )
    window.PagSeguro = { encryptCard: vi.fn().mockRejectedValue(new Error('encryption failed')) }
    renderModal(onClose)

    await fillValidCard(user)
    await user.click(screen.getByRole('button', { name: 'Confirmar compra' }))

    expect(
      await screen.findByText(
        'Pagamento recusado. Verifique os dados do cartão e tente novamente.',
      ),
    ).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    expect(orderCreateCalled).toBe(false)
  })
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run src/pages/Centro/Credits/BuyCreditsModal.test.tsx`
Expected: FAIL — `Failed to resolve import "./BuyCreditsModal"`.

- [ ] **Step 3: Implement `BuyCreditsModal`**

Create `src/pages/Centro/Credits/BuyCreditsModal.tsx`:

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
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/pages/Centro/Credits/BuyCreditsModal.test.tsx`
Expected: PASS (9 tests).

- [ ] **Step 5: Type-check and lint, then commit**

```bash
npx tsc -b --noEmit
npm run lint
git add src/pages/Centro/Credits/BuyCreditsModal.tsx src/pages/Centro/Credits/BuyCreditsModal.test.tsx
git commit -m "feat: add BuyCreditsModal for the 400-credit package"
```

---

### Task 4: `Créditos` page, nav, and routing

**Files:**
- Create: `src/pages/Centro/Credits/CreditOrderStatusBadge.tsx`
- Create: `src/pages/Centro/Credits/CreditOrderStatusBadge.test.tsx`
- Create: `src/pages/Centro/Credits/index.tsx`
- Create: `src/pages/Centro/Credits/index.test.tsx`
- Modify: `src/layout/paths.ts`
- Modify: `src/routes/index.tsx`

**Interfaces:**
- Consumes: `useUserCreditQuery` (existing, from the 2026-09-17 credit-balance feature), `useCreditOrdersQuery` (Task 2), `BuyCreditsModal` (Task 3), `CreditOrder` (Task 1).
- Produces: `CentroCreditsPage` (default export of `src/pages/Centro/Credits/index.tsx`), `CreditOrderStatusBadge({ status: string })`.

- [ ] **Step 1: Write the failing badge tests**

Create `src/pages/Centro/Credits/CreditOrderStatusBadge.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { CreditOrderStatusBadge } from './CreditOrderStatusBadge'

describe('CreditOrderStatusBadge', () => {
  it('renders the Pago label with the green status classes for PAID', () => {
    render(<CreditOrderStatusBadge status="PAID" />)

    const badge = screen.getByText('Pago')
    expect(badge).toHaveClass('bg-green-100', 'text-green-800')
  })

  it('renders the Recusado label with the red status classes for DECLINED', () => {
    render(<CreditOrderStatusBadge status="DECLINED" />)

    const badge = screen.getByText('Recusado')
    expect(badge).toHaveClass('bg-red-100', 'text-red-800')
  })

  it('falls back to the raw status with gray classes for an unrecognized status', () => {
    render(<CreditOrderStatusBadge status="IN_ANALYSIS" />)

    const badge = screen.getByText('IN_ANALYSIS')
    expect(badge).toHaveClass('bg-gray-100', 'text-gray-700')
  })
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run src/pages/Centro/Credits/CreditOrderStatusBadge.test.tsx`
Expected: FAIL — `Failed to resolve import "./CreditOrderStatusBadge"`.

- [ ] **Step 3: Implement the badge**

Create `src/pages/Centro/Credits/CreditOrderStatusBadge.tsx`:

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

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run src/pages/Centro/Credits/CreditOrderStatusBadge.test.tsx`
Expected: PASS (3 tests).

- [ ] **Step 5: Write the failing page tests**

Create `src/pages/Centro/Credits/index.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import CentroCreditsPage from './index'
import { useAuth } from '@/hooks/auth'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

const server = setupServer(
  http.get('*/users/:firebaseId', () => HttpResponse.json({ credit_amount: 40 })),
  http.get('*/users/:firebaseId/orders', () =>
    HttpResponse.json([
      {
        id: 1,
        quantity: 400,
        value: '10000.0',
        status: 'PAID',
        order_transaction: 'txn-1',
        created_at: '2026-09-20T12:00:00.000Z',
        updated_at: '2026-09-20T12:00:00.000Z',
      },
      {
        id: 2,
        quantity: 400,
        value: '10000.0',
        status: 'DECLINED',
        order_transaction: 'txn-2',
        created_at: '2026-09-21T12:00:00.000Z',
        updated_at: '2026-09-21T12:00:00.000Z',
      },
    ]),
  ),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

function renderPage() {
  mockedUseAuth.mockReturnValue({
    user: { uid: 'firebase_centro_1' } as never,
    role: 'documentation_center',
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <CentroCreditsPage />
    </QueryClientProvider>,
  )
}

describe('CentroCreditsPage', () => {
  it('shows the current credit balance', async () => {
    renderPage()
    expect(await screen.findByText('40')).toBeInTheDocument()
  })

  it('shows an error message when the balance fails to load', async () => {
    server.use(http.get('*/users/:firebaseId', () => new HttpResponse(null, { status: 500 })))
    renderPage()

    expect(
      await screen.findByText('Não foi possível carregar o saldo de créditos.'),
    ).toBeInTheDocument()
  })

  it('lists past orders with formatted date, currency, and status badges', async () => {
    renderPage()

    expect(await screen.findByText('Pago')).toBeInTheDocument()
    expect(screen.getByText('Recusado')).toBeInTheDocument()
    expect(screen.getAllByText('400')).toHaveLength(2)
    // Non-breaking space between "R$" and the amount — see the same note in
    // BuyCreditsModal.test.tsx's "shows the fixed package summary" test.
    expect(screen.getAllByText('R$ 10.000,00')).toHaveLength(2)
  })

  it('shows the empty message when there are no past orders', async () => {
    server.use(http.get('*/users/:firebaseId/orders', () => HttpResponse.json([])))
    renderPage()

    expect(await screen.findByText('Nenhuma compra realizada ainda.')).toBeInTheDocument()
  })

  it('shows an error message when the order history fails to load, independently of the balance', async () => {
    server.use(
      http.get('*/users/:firebaseId/orders', () => new HttpResponse(null, { status: 500 })),
    )
    renderPage()

    expect(await screen.findByText('40')).toBeInTheDocument()
    expect(
      await screen.findByText('Não foi possível carregar o histórico de compras.'),
    ).toBeInTheDocument()
  })

  it('opens the buy-credits modal', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Comprar Créditos' }))

    expect(screen.getByRole('dialog', { name: 'Comprar Créditos' })).toBeInTheDocument()
  })
})
```

- [ ] **Step 6: Run it to verify it fails**

Run: `npx vitest run src/pages/Centro/Credits/index.test.tsx`
Expected: FAIL — `Failed to resolve import "./index"`.

- [ ] **Step 7: Implement the page**

Create `src/pages/Centro/Credits/index.tsx`:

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

- [ ] **Step 8: Run the page and badge tests to verify they pass**

Run: `npx vitest run src/pages/Centro/Credits/`
Expected: PASS (all tests in both `index.test.tsx` and `CreditOrderStatusBadge.test.tsx`).

- [ ] **Step 9: Wire up the nav item**

In `src/layout/paths.ts`, add `CreditCard` to the existing `lucide-react` import:

```ts
import { FileText, Users, Building2, ListChecks, CreditCard, type LucideIcon } from 'lucide-react'
```

Add this line to `NAV_ITEMS`, after the `Cadastrar Ortodontista` (Centro) entry:

```ts
  { label: 'Créditos', path: '/centro/creditos', icon: CreditCard, roles: ['documentation_center'] },
```

- [ ] **Step 10: Wire up the route**

In `src/routes/index.tsx`, add the import alongside the other Centro page imports:

```tsx
import CentroCreditsPage from '@/pages/Centro/Credits'
```

Add the route inside the existing `documentation_center`-only `<ProtectedRoute>` group, alongside the other `/centro/*` routes:

```tsx
<Route path="/centro/creditos" element={<CentroCreditsPage />} />
```

- [ ] **Step 11: Type-check and run the full test suite**

```bash
npx tsc -b --noEmit
npm test
```

Expected: type-check clean; full suite green (no regressions in `src/layout/getAccessiblePaths.test.ts` or any routing-adjacent test — this only adds an entry, it doesn't change existing ones).

- [ ] **Step 12: Lint, then commit**

```bash
npm run lint
git add src/pages/Centro/Credits/ src/layout/paths.ts src/routes/index.tsx
git commit -m "feat: add the Créditos page with purchase history, nav item, and route"
```

---

### Task 5: Ordens de Serviço link, env var, and docs

**Files:**
- Modify: `src/pages/Centro/ServiceOrders/index.tsx`
- Modify: `src/pages/Centro/ServiceOrders/index.test.tsx`
- Modify: `.env.example`
- Modify: `CLAUDE.md`

**Interfaces:** none — this task only adds a link to a route Task 4 already created, an env var placeholder, and documentation. No new exports.

- [ ] **Step 1: Write the failing test for the new link**

In `src/pages/Centro/ServiceOrders/index.test.tsx`, find the test that asserts on the credit balance box (it currently checks for `userCredit.creditAmount` text once a branch is or isn't selected — read the file to find its exact current name and assertions before editing, since this file has changed since this plan was written). Add a new test, alongside it:

```ts
  it('links to the Créditos page from the balance box', async () => {
    renderPage()

    expect(await screen.findByRole('link', { name: 'Comprar créditos' })).toHaveAttribute(
      'href',
      '/centro/creditos',
    )
  })
```

(Match this new test's placement and any shared `renderPage()`/MSW setup to what's already in the file — don't introduce a second render helper.)

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run src/pages/Centro/ServiceOrders/index.test.tsx -t "Comprar créditos"`
Expected: FAIL — no such link exists yet.

- [ ] **Step 3: Add the link**

In `src/pages/Centro/ServiceOrders/index.tsx`, replace:

```tsx
      {userCredit && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
          Créditos disponíveis: <strong>{userCredit.creditAmount ?? 0}</strong>
        </div>
      )}
```

with:

```tsx
      {userCredit && (
        <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
          <span>
            Créditos disponíveis: <strong>{userCredit.creditAmount ?? 0}</strong>
          </span>
          <Link
            to="/centro/creditos"
            className="font-medium text-sky-600 hover:underline dark:text-sky-400"
          >
            Comprar créditos
          </Link>
        </div>
      )}
```

(`Link` is already imported at the top of this file from `react-router`, alongside `useSearchParams` — no import change needed. Confirm this before editing; if the import line has changed since this plan was written, extend whatever it currently imports rather than assuming its exact text.)

- [ ] **Step 4: Run the full file's tests to verify they pass**

Run: `npx vitest run src/pages/Centro/ServiceOrders/index.test.tsx`
Expected: PASS — every test in the file, old and new.

- [ ] **Step 5: Add the PagSeguro env var placeholder**

In `.env.example`, append:

```
# PagSeguro checkout public key (client-side card encryption only — the raw
# card number/CVV never reach this app's own backend). Get the real value
# from PagSeguro's dashboard for the Doctor Ortho account and set it in this
# project's Vercel environment variables; never commit a real key here.
VITE_PAGSEGURO_PUBLIC_KEY=
```

- [ ] **Step 6: Update `CLAUDE.md`**

Add a new Module Overview item, after item 5 (read the file first — its exact current item numbering may have shifted since this plan was written; insert as the next sequential item and adjust the number below if needed):

```
6. **Buying credits**: a Documentation Center can add to its account's credit balance from `/centro/creditos`, offering exactly one package — 400 credits for R$ 10.000,00 — charged via PagSeguro's browser SDK (card data encrypted client-side, raw PAN/CVV never reach this app's backend) and `POST /users/:firebaseId/orders` (same contract as the sibling `doctor-ortho` product's own credit-purchase flow; confirmed the backend endpoint has no `user_type` restriction). A `201` response does not by itself mean the charge succeeded — the returned order's `status` (`PAID`/`DECLINED`/other PagSeguro statuses) is the real signal, and only `PAID` actually increments `credit_amount` server-side. See Open Decision #14 for a real, pre-existing pricing-trust gap this flow does not fix.
```

Update the Routing Groups table's `/centro/*` row from:

```
| `/centro/*` (Service Orders, Cadastrar Ortodontista, Branches) | DefaultLayout | Documentation Center role |
```

to:

```
| `/centro/*` (Service Orders, Cadastrar Ortodontista, Branches, Créditos) | DefaultLayout | Documentation Center role |
```

Update the Project Structure's `shared/api/` listing, changing:

```
├── shared/api/            # TanStack Query hooks, one folder per domain
│   ├── DocumentationCenters/
│   ├── Branches/
│   ├── ServiceOrders/
│   ├── Users/             # reused — orthodontist pre-registration/lookup
│   └── Patients/          # bespoke hooks (usePatientsQuery, useCreatePatientMutation),
│                          # not createResourceHooks-based — the real endpoint's body is
│                          # flat/unwrapped, same reasoning as useCreateBranchServiceOrder
```

to:

```
├── shared/api/            # TanStack Query hooks, one folder per domain
│   ├── DocumentationCenters/
│   ├── Branches/
│   ├── ServiceOrders/
│   ├── Users/             # reused — orthodontist pre-registration/lookup
│   ├── Patients/          # bespoke hooks (usePatientsQuery, useCreatePatientMutation),
│   │                      # not createResourceHooks-based — the real endpoint's body is
│   │                      # flat/unwrapped, same reasoning as useCreateBranchServiceOrder
│   └── CreditOrders/      # bespoke hooks for the PagSeguro-backed buy-credits flow
```

Add a new Open Decision at the end of the "Open Decisions" section (renumber if the current last item's number has changed since this plan was written — it was #13 at the time of writing):

```
14. **Client-supplied price and quantity on `POST /users/:firebaseId/orders`** (backend/infra, not fixable from this frontend): the backend has no server-side price catalog — `order_params[:quantity]` and `order_params[:value]` come straight from the request body, and `order_params[:value]` is literally what gets charged via PagSeguro (`PagseguroService#build_request_body`'s `charges[0].amount.value`). This predates the 2026-09-23 buy-credits feature (doctor-ortho's own 3-option purchase UI has the identical gap) — this frontend mitigates it only by not exposing an editable amount field (the one package is hardcoded to `quantity: 400, value: 10000`, never read from user input), which narrows but doesn't close the gap: a tampered request via devtools/a proxy can still submit any `quantity`/`value` pair. Needs server-side validation of `value` against a fixed price-per-credit (or a small package catalog) before charging, independent of whatever the frontend sends. Same class of problem as Open Decisions #7/#8/#13 (unscoped/untrusted-input endpoints), flagged during this feature's design rather than its review.
```

- [ ] **Step 7: Run the full suite one more time**

```bash
npx tsc -b --noEmit
npm run lint
npm test
```

Expected: everything clean and green project-wide.

- [ ] **Step 8: Commit**

```bash
git add src/pages/Centro/ServiceOrders/index.tsx src/pages/Centro/ServiceOrders/index.test.tsx .env.example CLAUDE.md
git commit -m "feat: link to Créditos from Ordens de Serviço, add PagSeguro env var, update docs"
```

## Post-plan note

Per the spec's non-goals: no voucher/discount-code UI, no admin-wide orders view, no card-brand visual preview library, and no fix to the backend's client-supplied price/quantity trust gap (documented as Open Decision #14, not addressed here).
