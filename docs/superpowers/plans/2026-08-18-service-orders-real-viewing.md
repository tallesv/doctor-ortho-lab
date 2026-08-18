# Service Orders Real Viewing (4a) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Centro and Orthodontist real, read-only access to their actual Service Orders (list + detail), pointed at the real backend, without touching Admin's still-fully-mocked queue/detail flow at all.

**Architecture:** A brand-new, fully independent domain (`RealServiceOrder` type, two `createResourceHooks`-based hook sets, a small status-label utility) sits alongside the existing mocked `ServiceOrder`/`serviceOrderHooks` domain, which is untouched. A new detail page component is built for Centro/Orto and wired into their routes; Admin's route keeps mounting the existing component unchanged. Centro's and Orto's list pages swap their data source to the new real hooks.

**Tech Stack:** React 19, TypeScript, TanStack Query, React Router v7, MSW (`msw/node` in tests), Vitest + React Testing Library, Tailwind CSS v4.

## Global Constraints

- Real backend base URL: `http://localhost:3001`, no `/api` prefix (`VITE_API_BASE_URL`, already configured).
- All real-backend field names are snake_case on the wire; go through the existing `keysToCamelCase`/`keysToSnakeCase` transform in `src/shared/api/caseTransform.ts` (already normalizes `id`/`*Id` keys to strings) — no new transform code.
- Real `ServiceOrder` status is a 2-value enum: `sent | answered`. Never reuse the mock's 3-state `ServiceOrderStatus` type or its `getCenterStatusLabel`/`getAdminStatusLabel` utilities for the real domain — those keep serving Admin's mocked view exactly as today.
- `patientName` is present on every real API response. It must be carried on the type (documents that this is deliberate, not an oversight) but **never read or rendered** anywhere in the UI — LGPD requirement already established and reviewer-verified in this session's earlier work.
- No changes anywhere to: `src/shared/api/ServiceOrders/index.ts`, `src/@types/ServiceOrder.ts`, `src/mocks/handlers/serviceOrders.ts`, `src/mocks/data/serviceOrders.ts`, `src/pages/ServiceOrders/Detail/index.tsx`, `src/pages/Admin/**`, `src/pages/Centro/ServiceOrders/Nova/index.tsx`. These keep serving Admin's/Centro's existing mocked flows untouched.
- No new Firebase Storage / upload code, no "mark answered" action, no creation flow, no credit-system changes — all out of scope for this slice.
- UI copy is Portuguese, matching existing pages' tone exactly (see the current `Centro/ServiceOrders/index.tsx` and `Orto/Reports/index.tsx` for the established phrasing/classes to match).
- Test files mock Firebase via `vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))` and use `setupServer`/`msw`'s `http`/`HttpResponse`, matching the pattern already used in `Centro/ServiceOrders/index.test.tsx` and `Orto/Reports/index.test.tsx`.

---

### Task 1: Real Service Order domain (type, hooks, utilities) + standalone detail page

**Files:**
- Create: `src/@types/RealServiceOrder.ts`
- Modify: `src/@types/index.ts`
- Create: `src/shared/api/RealServiceOrders/index.ts`
- Create: `src/utils/realServiceOrderStatus.ts`
- Create: `src/utils/realServiceOrderStatus.test.ts`
- Create: `src/utils/formatDateOnly.ts`
- Create: `src/utils/formatDateOnly.test.ts`
- Create: `src/pages/ServiceOrders/RealDetail/index.tsx`
- Create: `src/pages/ServiceOrders/RealDetail/index.test.tsx`

**Interfaces:**
- Produces: `RealServiceOrder`, `RealServiceOrderStatus`, `RealDentition`, `RealPlanningOpinion`, `RealServiceOrderBranch`, `RealServiceOrderOrthodontist` (all exported from `@/@types`).
- Produces: `realServiceOrdersByBranchHooks` and `realServiceOrdersByUserHooks` — both `{ keys, useList, useGet, useCreate, useUpdate, useDelete }` shaped (from `createResourceHooks`), exported from `@/shared/api/RealServiceOrders`. Only `useList` and `useGet` are used in this plan.
  - `realServiceOrdersByBranchHooks.useList({ branchId })` → `GET /branches/{branchId}/service_orders`
  - `realServiceOrdersByUserHooks.useList({ firebaseId })` → `GET /users/{firebaseId}/service_orders`
  - Either hook set's `useGet(id)` → `GET /service_orders/{id}` (flat path, identical on both — `collectionPath` only affects `useList`/`useCreate`).
- Produces: `getRealStatusLabel(status: RealServiceOrderStatus): string` from `@/utils/realServiceOrderStatus`.
- Produces: `formatDateOnly(dateOnly: string): string` from `@/utils/formatDateOnly` — formats a `YYYY-MM-DD` string as `DD/MM/YYYY` without the UTC-midnight timezone shift a bare `new Date(dateOnly)` would introduce.
- Produces: default-exported `RealServiceOrderDetailPage` component from `@/pages/ServiceOrders/RealDetail`, reading `id` via `useParams()` and rendering via `realServiceOrdersByBranchHooks.useGet(id)`. Not yet wired into `src/routes/index.tsx` — that happens in Tasks 2 and 3, once each role's list page also moves to real data, so no route ever points a still-mocked list's "Ver" link at this real-only page.
- Consumes: `createResourceHooks` from `@/shared/api/createResourceHooks` (existing, unmodified), `keysToCamelCase`/`keysToSnakeCase` transform (existing, unmodified, applied automatically since both hook sets pass `paramKey`).

- [ ] **Step 1: Create the `RealServiceOrder` type**

`src/@types/RealServiceOrder.ts`:

```ts
export type RealServiceOrderStatus = 'sent' | 'answered'
export type RealDentition = 'permanent' | 'mixed' | 'deciduous'
export type RealPlanningOpinion = 'orthodontic' | 'ortho_surgical' | 'orthopedic'

export interface RealServiceOrderBranch {
  id: string
  documentationCenterId: string
  name: string
}

export interface RealServiceOrderOrthodontist {
  id: string
  name: string
  email: string
  phoneNumber: string
  specialty: string
  firebaseId: string
}

export interface RealServiceOrder {
  id: string
  branchId: string
  orthodontistId: string
  orderNumber: string
  status: RealServiceOrderStatus
  requestDate: string
  responseDate: string | null
  // Present on every real API response; intentionally never read or
  // rendered anywhere in the UI (LGPD — patient names must not appear).
  patientName: string
  age: number | null
  dentition: RealDentition
  opinion: RealPlanningOpinion
  upperArch: string | null
  lowerArch: string | null
  profileTeleradiography: string | null
  createdAt: string
  updatedAt: string
  branch: RealServiceOrderBranch
  orthodontist: RealServiceOrderOrthodontist
}
```

- [ ] **Step 2: Export it from the `@types` barrel**

Add to `src/@types/index.ts`:

```ts
export type {
  RealServiceOrder,
  RealServiceOrderStatus,
  RealDentition,
  RealPlanningOpinion,
  RealServiceOrderBranch,
  RealServiceOrderOrthodontist,
} from './RealServiceOrder'
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc -b`
Expected: no errors (the new type file has no consumers yet, but must compile cleanly on its own).

- [ ] **Step 4: Create the two real hook sets**

`src/shared/api/RealServiceOrders/index.ts`:

```ts
import { createResourceHooks } from '@/shared/api/createResourceHooks'
import type { RealServiceOrder } from '@/@types'

// Two hook sets share the same flat resource — useGet always resolves
// `/service_orders/{id}` regardless of which one is used — but differ in
// their list path. The real backend exposes two different collection
// routes for the same resource: one branch-scoped (Centro's list) and one
// user-scoped (Orto's list, and also usable for a Centro-wide view). Only
// useList and useGet are exercised by this plan; useCreate/useUpdate/
// useDelete exist because createResourceHooks always returns them, but
// creation lands in a later sub-project.
export const realServiceOrdersByBranchHooks = createResourceHooks<RealServiceOrder>(
  'service_orders',
  {
    entityLabel: 'Ordem de Serviço',
    paramKey: 'service_order',
    collectionPath: '/branches/{branchId}/service_orders',
  },
)

export const realServiceOrdersByUserHooks = createResourceHooks<RealServiceOrder>(
  'service_orders',
  {
    entityLabel: 'Ordem de Serviço',
    paramKey: 'service_order',
    collectionPath: '/users/{firebaseId}/service_orders',
  },
)
```

No dedicated test file for this module — matching the established pattern for `branchHooks` (`src/shared/api/Branches/index.ts`), which also has no standalone test file. Both hook sets are thin, direct instantiations of the already-tested `createResourceHooks` factory; they're proven end-to-end through their consumers (the detail page below, and the list pages in Tasks 2-3).

- [ ] **Step 5: Write the failing test for `getRealStatusLabel`**

`src/utils/realServiceOrderStatus.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { getRealStatusLabel } from './realServiceOrderStatus'

describe('getRealStatusLabel', () => {
  it('maps sent to Enviado', () => {
    expect(getRealStatusLabel('sent')).toBe('Enviado')
  })

  it('maps answered to Respondido', () => {
    expect(getRealStatusLabel('answered')).toBe('Respondido')
  })
})
```

Run: `npx vitest run src/utils/realServiceOrderStatus.test.ts`
Expected: FAIL — `realServiceOrderStatus.ts` doesn't exist yet.

- [ ] **Step 6: Implement `getRealStatusLabel`**

`src/utils/realServiceOrderStatus.ts`:

```ts
import type { RealServiceOrderStatus } from '@/@types'

const REAL_STATUS_LABEL: Record<RealServiceOrderStatus, string> = {
  sent: 'Enviado',
  answered: 'Respondido',
}

export function getRealStatusLabel(status: RealServiceOrderStatus): string {
  return REAL_STATUS_LABEL[status]
}
```

Run: `npx vitest run src/utils/realServiceOrderStatus.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 7: Write the failing test for `formatDateOnly`**

`src/utils/formatDateOnly.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { formatDateOnly } from './formatDateOnly'

describe('formatDateOnly', () => {
  it('formats a YYYY-MM-DD string as DD/MM/YYYY without shifting the day', () => {
    expect(formatDateOnly('2026-08-08')).toBe('08/08/2026')
  })

  it('formats a date at the start of a month correctly', () => {
    expect(formatDateOnly('2026-01-01')).toBe('01/01/2026')
  })
})
```

Run: `npx vitest run src/utils/formatDateOnly.test.ts`
Expected: FAIL — `formatDateOnly.ts` doesn't exist yet.

- [ ] **Step 8: Implement `formatDateOnly`**

`src/utils/formatDateOnly.ts`:

```ts
// Rails date-only fields (e.g. `request_date`) arrive as "YYYY-MM-DD" with
// no time component. `new Date('YYYY-MM-DD')` parses that as UTC midnight,
// which can render as the PREVIOUS day in timezones behind UTC (e.g.
// Brazil). Appending a local-midnight time avoids that shift, since both
// the parse and the format below then use the same local timezone.
export function formatDateOnly(dateOnly: string): string {
  return new Date(`${dateOnly}T00:00:00`).toLocaleDateString('pt-BR')
}
```

Run: `npx vitest run src/utils/formatDateOnly.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 9: Write the failing test for the new detail page**

`src/pages/ServiceOrders/RealDetail/index.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Routes, Route } from 'react-router'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import RealServiceOrderDetailPage from './index'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))

const RAW_SERVICE_ORDER = {
  id: 3,
  branch_id: 3,
  orthodontist_id: 1,
  order_number: 'OS-2026-001',
  status: 'sent',
  request_date: '2026-08-08',
  response_date: null,
  patient_name: 'Maria Silva',
  age: 14,
  dentition: 'mixed',
  opinion: 'ortho_surgical',
  upper_arch: 'https://firebasestorage.googleapis.com/arco-superior.jpg',
  lower_arch: 'https://firebasestorage.googleapis.com/arco-inferior.jpg',
  profile_teleradiography: 'https://firebasestorage.googleapis.com/telerradiografia.jpg',
  created_at: '2026-08-08T10:00:00.000Z',
  updated_at: '2026-08-08T10:00:00.000Z',
  branch: { id: 3, documentation_center_id: 4, name: 'Filial Paulista' },
  orthodontist: {
    id: 1,
    name: 'Dr. Exemplo',
    email: 'exemplo@clinicabr.com',
    phone_number: '(11) 99999-9999',
    specialty: 'Ortodontia',
    firebase_id: 'firebase_123456',
  },
}

const server = setupServer(
  http.get('*/service_orders/:id', ({ params }) => {
    if (params.id !== '3') return new HttpResponse(null, { status: 404 })
    return HttpResponse.json(RAW_SERVICE_ORDER)
  }),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

function renderDetail(id: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/os/${id}`]}>
        <Routes>
          <Route path="/os/:id" element={<RealServiceOrderDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('RealServiceOrderDetailPage', () => {
  it('renders the request data from the real API shape', async () => {
    renderDetail('3')

    expect(
      await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Dr. Exemplo · exemplo@clinicabr.com · OS OS-2026-001', { exact: false }),
    ).toBeInTheDocument()
    expect(screen.getByText('Mista')).toBeInTheDocument()
    expect(screen.getByText('Orto-cirúrgico')).toBeInTheDocument()
    expect(screen.getByText('08/08/2026')).toBeInTheDocument()
    expect(screen.getByText('Enviado')).toBeInTheDocument()
  })

  it('does not render patientName anywhere (LGPD)', async () => {
    renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    expect(screen.queryByText('Maria Silva')).not.toBeInTheDocument()
  })

  it('shows Respondido status for an answered order', async () => {
    server.use(
      http.get('*/service_orders/:id', () =>
        HttpResponse.json({ ...RAW_SERVICE_ORDER, status: 'answered' }),
      ),
    )
    renderDetail('3')

    expect(await screen.findByText('Respondido')).toBeInTheDocument()
  })

  it('links the three exam files with distinct labels', async () => {
    renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    expect(screen.getByRole('link', { name: '📎 Arco superior' })).toHaveAttribute(
      'href',
      RAW_SERVICE_ORDER.upper_arch,
    )
    expect(screen.getByRole('link', { name: '📎 Arco inferior' })).toHaveAttribute(
      'href',
      RAW_SERVICE_ORDER.lower_arch,
    )
    expect(screen.getByRole('link', { name: '📎 Telerradiografia' })).toHaveAttribute(
      'href',
      RAW_SERVICE_ORDER.profile_teleradiography,
    )
  })

  it('omits a file link when that field is null', async () => {
    server.use(
      http.get('*/service_orders/:id', () =>
        HttpResponse.json({ ...RAW_SERVICE_ORDER, profile_teleradiography: null }),
      ),
    )
    renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    expect(screen.queryByRole('link', { name: '📎 Telerradiografia' })).not.toBeInTheDocument()
  })

  it('shows an error message when the request fails', async () => {
    server.use(http.get('*/service_orders/:id', () => new HttpResponse(null, { status: 500 })))
    renderDetail('3')

    expect(
      await screen.findByText('Não foi possível carregar a ordem de serviço.'),
    ).toBeInTheDocument()
  })
})
```

Run: `npx vitest run src/pages/ServiceOrders/RealDetail/index.test.tsx`
Expected: FAIL — `src/pages/ServiceOrders/RealDetail/index.tsx` doesn't exist yet.

- [ ] **Step 10: Implement the detail page**

`src/pages/ServiceOrders/RealDetail/index.tsx`:

```tsx
import { useParams } from 'react-router'
import { realServiceOrdersByBranchHooks } from '@/shared/api/RealServiceOrders'
import { getRealStatusLabel } from '@/utils/realServiceOrderStatus'
import { formatDateOnly } from '@/utils/formatDateOnly'
import type { RealDentition, RealPlanningOpinion } from '@/@types'

const DENTITION_LABEL: Record<RealDentition, string> = {
  permanent: 'Permanente',
  mixed: 'Mista',
  deciduous: 'Decídua',
}

const OPINION_LABEL: Record<RealPlanningOpinion, string> = {
  orthodontic: 'Ortodôntico',
  ortho_surgical: 'Orto-cirúrgico',
  orthopedic: 'Ortopédico',
}

export default function RealServiceOrderDetailPage() {
  const { id = '' } = useParams()
  const { data: os, isLoading, isError } = realServiceOrdersByBranchHooks.useGet(id)

  if (isLoading) {
    return <p className="text-sm text-gray-500 dark:text-gray-400">Carregando...</p>
  }

  if (isError || !os) {
    return (
      <p className="text-sm text-red-600 dark:text-red-400">
        Não foi possível carregar a ordem de serviço.
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
          Assistente Automático - {os.branch.name}
        </h1>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {os.orthodontist.name} · {os.orthodontist.email} · OS {os.orderNumber}
        </p>
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          Dados da requisição
        </h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              Dentição
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">
              {DENTITION_LABEL[os.dentition]}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              Opinião de planejamento
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">
              {OPINION_LABEL[os.opinion]}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              Enviado em
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">
              {formatDateOnly(os.requestDate)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              Status
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">
              {getRealStatusLabel(os.status)}
            </dd>
          </div>
        </dl>
        <div className="mt-4 flex flex-wrap gap-4 text-sm">
          {os.upperArch && (
            <a
              href={os.upperArch}
              target="_blank"
              rel="noreferrer"
              className="text-sky-600 hover:underline dark:text-sky-400"
            >
              📎 Arco superior
            </a>
          )}
          {os.lowerArch && (
            <a
              href={os.lowerArch}
              target="_blank"
              rel="noreferrer"
              className="text-sky-600 hover:underline dark:text-sky-400"
            >
              📎 Arco inferior
            </a>
          )}
          {os.profileTeleradiography && (
            <a
              href={os.profileTeleradiography}
              target="_blank"
              rel="noreferrer"
              className="text-sky-600 hover:underline dark:text-sky-400"
            >
              📎 Telerradiografia
            </a>
          )}
        </div>
      </div>
    </div>
  )
}
```

Run: `npx vitest run src/pages/ServiceOrders/RealDetail/index.test.tsx`
Expected: PASS (6 tests).

- [ ] **Step 11: Full verification**

Run: `npx tsc -b && npx eslint . && npx vitest run`
Expected: typecheck clean, lint clean, full suite green (no other file touched — no regressions possible, but confirms nothing broke).

- [ ] **Step 12: Commit**

```bash
git add src/@types/RealServiceOrder.ts src/@types/index.ts src/shared/api/RealServiceOrders/index.ts src/utils/realServiceOrderStatus.ts src/utils/realServiceOrderStatus.test.ts src/utils/formatDateOnly.ts src/utils/formatDateOnly.test.ts src/pages/ServiceOrders/RealDetail/index.tsx src/pages/ServiceOrders/RealDetail/index.test.tsx
git commit -m "feat: add real Service Order domain and read-only detail page"
```

---

### Task 2: Centro's list page — real data, drop the "Não visualizado" badge, wire routing

**Files:**
- Modify: `src/pages/Centro/ServiceOrders/index.tsx`
- Modify: `src/pages/Centro/ServiceOrders/index.test.tsx`
- Modify: `src/routes/index.tsx`

**Interfaces:**
- Consumes (from Task 1): `realServiceOrdersByBranchHooks` from `@/shared/api/RealServiceOrders`, `getRealStatusLabel` from `@/utils/realServiceOrderStatus`, `formatDateOnly` from `@/utils/formatDateOnly`, `RealServiceOrderDetailPage` (default export) from `@/pages/ServiceOrders/RealDetail`.
- Consumes (existing, unchanged): `branchHooks` from `@/shared/api/Branches` (still used for the branch selector and the credits banner — unaffected by this task).
- No new exports — this task only rewires an existing page and route.

- [ ] **Step 1: Rewrite the failing/updated test file**

Replace the full contents of `src/pages/Centro/ServiceOrders/index.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import CentroServiceOrdersPage from './index'
import { useAuth } from '@/hooks/auth'
import { STUB_CREDIT_BALANCE } from '@/shared/api/Branches'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

const LOCAL_BRANCHES = [
  { id: 'branch-1', documentation_center_id: 'center-1', name: 'Unidade Matriz' },
  { id: 'branch-2', documentation_center_id: 'center-1', name: 'Unidade Sul' },
]

function serviceOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: 3,
    branch_id: 3,
    orthodontist_id: 1,
    order_number: 'OS-2026-001',
    status: 'sent',
    request_date: '2026-08-08',
    response_date: null,
    patient_name: 'Maria Silva',
    age: 14,
    dentition: 'mixed',
    opinion: 'ortho_surgical',
    upper_arch: null,
    lower_arch: null,
    profile_teleradiography: null,
    created_at: '2026-08-08T10:00:00.000Z',
    updated_at: '2026-08-08T10:00:00.000Z',
    branch: { id: 3, documentation_center_id: 4, name: 'Filial Paulista' },
    orthodontist: {
      id: 1,
      name: 'Dr. Exemplo',
      email: 'exemplo@clinicabr.com',
      phone_number: '(11) 99999-9999',
      specialty: 'Ortodontia',
      firebase_id: 'firebase_123456',
    },
    ...overrides,
  }
}

const BRANCH_1_ORDERS = [serviceOrder({ id: 10, order_number: 'OS-2026-010' })]
const BRANCH_2_ORDERS = [serviceOrder({ id: 20, order_number: 'OS-2026-020' })]

const server = setupServer(
  http.get('*/users/:firebaseId/branches', () => HttpResponse.json(LOCAL_BRANCHES)),
  http.get('*/branches/:branchId/service_orders', ({ params }) => {
    if (params.branchId === 'branch-1') return HttpResponse.json(BRANCH_1_ORDERS)
    if (params.branchId === 'branch-2') return HttpResponse.json(BRANCH_2_ORDERS)
    return HttpResponse.json([])
  }),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

function renderPage(initialPath = '/centro/ordens-de-servico') {
  mockedUseAuth.mockReturnValue({
    user: { uid: 'firebase_doccenter_1' } as never,
    role: 'documentation_center',
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <CentroServiceOrdersPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('CentroServiceOrdersPage', () => {
  it('defaults to the first branch and lists only its service orders', async () => {
    renderPage()

    await waitFor(() => expect(screen.getByText('OS-2026-010')).toBeInTheDocument())
    expect(screen.queryByText('OS-2026-020')).not.toBeInTheDocument()
  })

  it('shows the credits available for the selected branch', async () => {
    renderPage()

    await waitFor(() =>
      expect(screen.getByText(String(STUB_CREDIT_BALANCE))).toBeInTheDocument(),
    )
  })

  it('does not show a "Não visualizado" badge (no such field on the real backend)', async () => {
    renderPage()

    await waitFor(() => expect(screen.getByText('OS-2026-010')).toBeInTheDocument())
    expect(screen.queryByText('Não visualizado')).not.toBeInTheDocument()
  })

  it('switches branches via the selector and reloads the list', async () => {
    const user = userEvent.setup()
    renderPage()

    await waitFor(() => expect(screen.getByText('OS-2026-010')).toBeInTheDocument())

    await user.selectOptions(screen.getByLabelText('Filial:'), 'branch-2')

    await waitFor(() => expect(screen.getByText('OS-2026-020')).toBeInTheDocument())
    expect(screen.queryByText('OS-2026-010')).not.toBeInTheDocument()
  })

  it('shows an error message and does not fetch service orders unscoped when branches fail to load', async () => {
    server.use(
      http.get('*/users/:firebaseId/branches', () => new HttpResponse(null, { status: 500 })),
    )
    renderPage()

    expect(await screen.findByText('Não foi possível carregar as filiais.')).toBeInTheDocument()
    expect(screen.queryByText('OS-2026-010')).not.toBeInTheDocument()
    expect(screen.queryByText('OS-2026-020')).not.toBeInTheDocument()
  })

  it('links "Ver" to the correct OS detail path', async () => {
    renderPage()

    await waitFor(() => expect(screen.getByText('OS-2026-010')).toBeInTheDocument())

    const row = screen.getByText('OS-2026-010').closest('tr')!
    expect(within(row).getByRole('link', { name: 'Ver' })).toHaveAttribute(
      'href',
      '/centro/ordens-de-servico/10',
    )
  })

  it('shows the Enviado/Respondido status labels', async () => {
    server.use(
      http.get('*/branches/:branchId/service_orders', () =>
        HttpResponse.json([
          serviceOrder({ id: 11, order_number: 'OS-2026-011', status: 'answered' }),
        ]),
      ),
    )
    renderPage()

    await waitFor(() => expect(screen.getByText('OS-2026-011')).toBeInTheDocument())
    expect(screen.getByText('Respondido')).toBeInTheDocument()
  })
})
```

Run: `npx vitest run src/pages/Centro/ServiceOrders/index.test.tsx`
Expected: FAIL — the page still queries the mocked `/service-orders` domain and still renders the "Não visualizado" badge; none of the new assertions can pass against it yet.

- [ ] **Step 2: Rewire the page to the real domain**

Replace the full contents of `src/pages/Centro/ServiceOrders/index.tsx`:

```tsx
import type { ChangeEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAuth } from '@/hooks/auth'
import { branchHooks } from '@/shared/api/Branches'
import { realServiceOrdersByBranchHooks } from '@/shared/api/RealServiceOrders'
import { getRealStatusLabel } from '@/utils/realServiceOrderStatus'
import { formatDateOnly } from '@/utils/formatDateOnly'

export default function CentroServiceOrdersPage() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const { data: branches, isError: isBranchesError } = branchHooks.useList(
    user?.uid ? { firebaseId: user.uid } : undefined,
  )

  const branchIdParam = searchParams.get('branchId')
  const selectedBranchId = branchIdParam ?? branches?.[0]?.id
  const selectedBranch = branches?.find((branch) => branch.id === selectedBranchId)

  const {
    data: serviceOrders,
    isLoading,
    isError,
  } = realServiceOrdersByBranchHooks.useList(
    selectedBranchId ? { branchId: selectedBranchId } : undefined,
    { enabled: Boolean(selectedBranchId) },
  )

  function handleBranchChange(event: ChangeEvent<HTMLSelectElement>) {
    setSearchParams({ branchId: event.target.value })
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
          Ordens de Serviço
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-gray-600 dark:text-gray-400">
          O assistente automático receberá a documentação e fornecerá uma segunda opinião sobre o
          diagnóstico, bem como sobre as possibilidades de abordagens e diagnósticos exclusivamente
          ortodônticos.
        </p>
      </div>

      {isBranchesError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          Não foi possível carregar as filiais.
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
          Filial:
          <select
            value={selectedBranchId ?? ''}
            onChange={handleBranchChange}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
          >
            {branches?.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        </label>

        <Link
          to={`/centro/ordens-de-servico/nova${selectedBranchId ? `?branchId=${selectedBranchId}` : ''}`}
          className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600"
        >
          + Nova Ordem de Serviço
        </Link>
      </div>

      {selectedBranch && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
          Créditos disponíveis: <strong>{selectedBranch.creditBalance}</strong>
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 dark:bg-gray-800">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Ordem de Serviço
              </th>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Ortodontista
              </th>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Enviado em
              </th>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Status
              </th>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300" />
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-gray-500 dark:text-gray-400">
                  Carregando...
                </td>
              </tr>
            )}
            {!isLoading && isError && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-red-600 dark:text-red-400">
                  Não foi possível carregar as ordens de serviço.
                </td>
              </tr>
            )}
            {!isLoading && !isError && serviceOrders?.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-gray-500 dark:text-gray-400">
                  Nenhuma ordem de serviço enviada para esta filial.
                </td>
              </tr>
            )}
            {serviceOrders?.map((os) => (
              <tr key={os.id} className="border-t border-gray-200 dark:border-gray-700">
                <td className="px-4 py-2 font-mono text-gray-900 dark:text-gray-100">
                  {os.orderNumber}
                </td>
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">
                  {os.orthodontist.name}
                </td>
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">
                  {formatDateOnly(os.requestDate)}
                </td>
                <td className="px-4 py-2">
                  <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                    {getRealStatusLabel(os.status)}
                  </span>
                </td>
                <td className="px-4 py-2">
                  <Link
                    to={`/centro/ordens-de-servico/${os.id}`}
                    className="text-sm font-medium text-sky-600 hover:underline dark:text-sky-400"
                  >
                    Ver
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
```

Run: `npx vitest run src/pages/Centro/ServiceOrders/index.test.tsx`
Expected: PASS (7 tests).

- [ ] **Step 3: Wire `/centro/ordens-de-servico/:id` to the new detail page**

In `src/routes/index.tsx`:

Change the import:

```ts
import RealServiceOrderDetailPage from '@/pages/ServiceOrders/RealDetail'
```

(keep the existing `import ServiceOrderDetailPage from '@/pages/ServiceOrders/Detail'` — Admin's route below still needs it)

Change the Centro route from:

```tsx
<Route path="/centro/ordens-de-servico/:id" element={<ServiceOrderDetailPage />} />
```

to:

```tsx
<Route path="/centro/ordens-de-servico/:id" element={<RealServiceOrderDetailPage />} />
```

Leave `/orto/:id` and `/admin/relatorios/:id` exactly as they are — `/orto/:id` moves to the new component in Task 3, together with Orto's list page; `/admin/relatorios/:id` never moves.

- [ ] **Step 4: Full verification**

Run: `npx tsc -b && npx eslint . && npx vitest run`
Expected: typecheck clean, lint clean, full suite green — including `src/routes/index.test.tsx` unmodified: it has no test that renders `/centro/ordens-de-servico/:id` (only `/centro/ordens-de-servico/nova`, a different static route matched before `:id`, and unaffected), so this task's routing change breaks nothing there. (The equivalent `/orto/:id` test in that file does need updating — that happens in Task 3, which is the task that changes that route.)

- [ ] **Step 5: Commit**

```bash
git add src/pages/Centro/ServiceOrders/index.tsx src/pages/Centro/ServiceOrders/index.test.tsx src/routes/index.tsx
git commit -m "feat: point Centro's Service Orders list and detail route at real data"
```

---

### Task 3: Orto's list page — real data, "Filial" column, wire routing

**Files:**
- Modify: `src/pages/Orto/Reports/index.tsx`
- Modify: `src/pages/Orto/Reports/index.test.tsx`
- Modify: `src/routes/index.tsx`
- Modify: `src/routes/index.test.tsx`

**Interfaces:**
- Consumes (from Task 1): `realServiceOrdersByUserHooks` from `@/shared/api/RealServiceOrders`, `getRealStatusLabel` from `@/utils/realServiceOrderStatus`, `formatDateOnly` from `@/utils/formatDateOnly`, `RealServiceOrderDetailPage` (default export) from `@/pages/ServiceOrders/RealDetail` (already wired for Centro in Task 2 — this task adds the second route pointing at the same component).
- No new exports — this task only rewires an existing page and route.

- [ ] **Step 1: Rewrite the failing/updated test file**

Replace the full contents of `src/pages/Orto/Reports/index.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Routes, Route } from 'react-router'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import OrtoReportsPage from './index'
import { useAuth } from '@/hooks/auth'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

function serviceOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: 3,
    branch_id: 3,
    orthodontist_id: 1,
    order_number: 'OS-2026-001',
    status: 'sent',
    request_date: '2026-08-08',
    response_date: null,
    patient_name: 'Maria Silva',
    age: 14,
    dentition: 'mixed',
    opinion: 'ortho_surgical',
    upper_arch: null,
    lower_arch: null,
    profile_teleradiography: null,
    created_at: '2026-08-08T10:00:00.000Z',
    updated_at: '2026-08-08T10:00:00.000Z',
    branch: { id: 3, documentation_center_id: 4, name: 'Filial Paulista' },
    orthodontist: {
      id: 1,
      name: 'Dr. Exemplo',
      email: 'exemplo@clinicabr.com',
      phone_number: '(11) 99999-9999',
      specialty: 'Ortodontia',
      firebase_id: 'firebase_123456',
    },
    ...overrides,
  }
}

const MY_ORDERS = [serviceOrder({ id: 10, order_number: 'OS-2026-010' })]

let requestedUrls: string[] = []

const server = setupServer(
  http.get('*/users/:firebaseId/service_orders', ({ params, request }) => {
    requestedUrls.push(request.url)
    if (params.firebaseId === 'firebase_orto_1') return HttpResponse.json(MY_ORDERS)
    return HttpResponse.json([])
  }),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
beforeEach(() => {
  mockedUseAuth.mockReset()
  requestedUrls = []
})
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

function mockSignedInAs(uid: string | null) {
  mockedUseAuth.mockReturnValue({
    user: uid ? ({ uid } as never) : null,
    role: 'orthodontist',
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/orto']}>
        <Routes>
          <Route path="/orto" element={<OrtoReportsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('OrtoReportsPage', () => {
  it("shows the signed-in orthodontist's own service orders", async () => {
    mockSignedInAs('firebase_orto_1')
    renderPage()

    await waitFor(() => expect(screen.getByText('OS-2026-010')).toBeInTheDocument())
  })

  it('shows the branch name under a "Filial" column, not a documentation center name', async () => {
    mockSignedInAs('firebase_orto_1')
    renderPage()

    expect(await screen.findByText('Filial')).toBeInTheDocument()
    expect(screen.queryByText('Centro de Documentação')).not.toBeInTheDocument()

    const row = await screen.findByText('OS-2026-010').then((el) => el.closest('tr')!)
    expect(within(row).getByText('Filial Paulista')).toBeInTheDocument()
  })

  it('shows the Enviado/Respondido status label', async () => {
    mockSignedInAs('firebase_orto_1')
    server.use(
      http.get('*/users/:firebaseId/service_orders', () =>
        HttpResponse.json([serviceOrder({ id: 11, order_number: 'OS-2026-011', status: 'answered' })]),
      ),
    )
    renderPage()

    const row = await screen.findByText('OS-2026-011').then((el) => el.closest('tr')!)
    expect(within(row).getByText('Respondido')).toBeInTheDocument()
  })

  it('links "Ver" to the Orto OS detail route', async () => {
    mockSignedInAs('firebase_orto_1')
    renderPage()

    const row = await screen.findByText('OS-2026-010').then((el) => el.closest('tr')!)
    expect(within(row).getByRole('link', { name: 'Ver' })).toHaveAttribute('href', '/orto/10')
  })

  it('shows the empty-state message when the signed-in orthodontist has no service orders', async () => {
    mockSignedInAs('firebase_someone_else')
    renderPage()

    expect(await screen.findByText('Nenhum relatório encontrado.')).toBeInTheDocument()
  })

  it('shows the empty state and fetches nothing when the signed-in user has no uid, rather than leaking every orthodontist\'s orders', async () => {
    mockSignedInAs(null)
    renderPage()

    expect(await screen.findByText('Nenhum relatório encontrado.')).toBeInTheDocument()
    expect(requestedUrls.length).toBe(0)
  })
})
```

Run: `npx vitest run src/pages/Orto/Reports/index.test.tsx`
Expected: FAIL — the page still queries the mocked domain by `orthodontistEmail` and still shows the "Centro de Documentação" column.

- [ ] **Step 2: Rewire the page to the real domain**

Replace the full contents of `src/pages/Orto/Reports/index.tsx`:

```tsx
import { Link } from 'react-router'
import { useAuth } from '@/hooks/auth'
import { realServiceOrdersByUserHooks } from '@/shared/api/RealServiceOrders'
import { getRealStatusLabel } from '@/utils/realServiceOrderStatus'
import { formatDateOnly } from '@/utils/formatDateOnly'

export default function OrtoReportsPage() {
  const { user } = useAuth()
  const hasUid = Boolean(user?.uid)
  const {
    data: serviceOrders,
    isLoading,
    isError,
  } = realServiceOrdersByUserHooks.useList(
    hasUid ? { firebaseId: user!.uid } : undefined,
    { enabled: hasUid },
  )
  const rows = hasUid ? serviceOrders : []

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
          Meus Relatórios
        </h1>
      </div>

      <div className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 dark:bg-gray-800">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Filial
              </th>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Ordem de Serviço
              </th>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Recebido em
              </th>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Status
              </th>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300" />
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-gray-500 dark:text-gray-400">
                  Carregando...
                </td>
              </tr>
            )}
            {!isLoading && isError && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-red-600 dark:text-red-400">
                  Não foi possível carregar os relatórios.
                </td>
              </tr>
            )}
            {!isLoading && !isError && rows?.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-gray-500 dark:text-gray-400">
                  Nenhum relatório encontrado.
                </td>
              </tr>
            )}
            {rows?.map((os) => (
              <tr key={os.id} className="border-t border-gray-200 dark:border-gray-700">
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">{os.branch.name}</td>
                <td className="px-4 py-2 font-mono text-gray-900 dark:text-gray-100">
                  {os.orderNumber}
                </td>
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">
                  {formatDateOnly(os.requestDate)}
                </td>
                <td className="px-4 py-2">
                  <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                    {getRealStatusLabel(os.status)}
                  </span>
                </td>
                <td className="px-4 py-2">
                  <Link
                    to={`/orto/${os.id}`}
                    className="text-sm font-medium text-sky-600 hover:underline dark:text-sky-400"
                  >
                    Ver
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
```

Run: `npx vitest run src/pages/Orto/Reports/index.test.tsx`
Expected: PASS (6 tests).

- [ ] **Step 3: Wire `/orto/:id` to the new detail page**

In `src/routes/index.tsx`, change:

```tsx
<Route path="/orto/:id" element={<ServiceOrderDetailPage />} />
```

to:

```tsx
<Route path="/orto/:id" element={<RealServiceOrderDetailPage />} />
```

`ServiceOrderDetailPage` (the old, mock-backed component) now has exactly one remaining route — `/admin/relatorios/:id` — leave that import and route untouched.

- [ ] **Step 4: Fix the now-broken route test for `/orto/:id`**

`src/routes/index.test.tsx` has an existing test, `'renders the OS detail page at /orto/:id for an orthodontist'` (currently around line 109), that renders `/orto/${serviceOrdersFixture[0].id}` and asserts against the mocked domain's fixture data. Once this task's routing change lands, that route mounts `RealServiceOrderDetailPage`, which fetches `GET /service_orders/:id` from the real domain — the mocked fixture is never consulted, so this test would fail (no handler registered for that path in this file's `server`).

Replace that one test with:

```tsx
  it('renders the real OS detail page at /orto/:id for an orthodontist', async () => {
    mockAuth('orthodontist')
    server.use(
      http.get('*/service_orders/:id', () =>
        HttpResponse.json({
          id: 7,
          branch_id: 3,
          orthodontist_id: 1,
          order_number: 'OS-2026-007',
          status: 'sent',
          request_date: '2026-08-08',
          response_date: null,
          patient_name: 'Paciente Exemplo',
          age: 12,
          dentition: 'permanent',
          opinion: 'orthodontic',
          upper_arch: null,
          lower_arch: null,
          profile_teleradiography: null,
          created_at: '2026-08-08T10:00:00.000Z',
          updated_at: '2026-08-08T10:00:00.000Z',
          branch: { id: 3, documentation_center_id: 4, name: 'Filial Paulista' },
          orthodontist: {
            id: 1,
            name: 'Dr. Exemplo',
            email: 'exemplo@clinicabr.com',
            phone_number: '(11) 99999-9999',
            specialty: 'Ortodontia',
            firebase_id: 'firebase_123456',
          },
        }),
      ),
    )
    renderAt('/orto/7')

    expect(
      await screen.findByRole('heading', {
        name: 'Assistente Automático - Filial Paulista',
      }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Dados da requisição' })).toBeInTheDocument()
  })
```

Leave the `/admin/relatorios/:id` test (immediately below it) untouched — that route still mounts the old component against the old mocked fixture, unaffected by this task.

Run: `npx vitest run src/routes/index.test.tsx`
Expected: PASS (8 tests) — the `/orto/:id` test now exercises the real domain; every other test in the file is unaffected.

- [ ] **Step 5: Full verification**

Run: `npx tsc -b && npx eslint . && npx vitest run`
Expected: typecheck clean, lint clean, full suite green.

- [ ] **Step 6: Commit**

```bash
git add src/pages/Orto/Reports/index.tsx src/pages/Orto/Reports/index.test.tsx src/routes/index.tsx src/routes/index.test.tsx
git commit -m "feat: point Orto's Service Orders list and detail route at real data"
```
