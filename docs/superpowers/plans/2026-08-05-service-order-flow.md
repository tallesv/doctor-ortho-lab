# Service Order Flow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the three-screen "Assistente Automático" Service Order flow (Service Orders list, New Service Order form, shared role-gated OS Detail page) on mocked data, replacing the current placeholders.

**Architecture:** `ServiceOrder`'s type is revised to match the real form (orthodontist name/email instead of an id reference, dentição, planning opinion, file names, dual report URLs, an `adminChanged` flag). `serviceOrderHooks` comes from the existing `createResourceHooks` factory, exactly like `branchHooks`; two hand-written hooks layer on top for the two actions the generic factory can't express (a silent "mark viewed" PATCH with no toast, and an Admin-only "send report" PATCH with a custom payload/toast). The OS Detail page is one component mounted at three routes, reading `role` from `useAuth()` to decide what to render. Everything runs against MSW mocks, following the Branches feature's established pattern exactly.

**Tech Stack:** React 19, TypeScript, React Router v7, TanStack Query, React Hook Form + Zod, MSW, sonner, Tailwind v4, Vitest + React Testing Library.

## Global Constraints

- Path alias `@/` maps to `src/` everywhere.
- All UI-facing text is Brazilian Portuguese (pt-BR) — exact copy given in each task must be used verbatim.
- Tailwind CSS v4 only — no UI component library.
- `npm run lint` must pass with zero warnings.
- TDD: a failing test is written before the implementation for every file with real logic. Pure type/config/mock-data plumbing is verified via `npm run build` instead (Task 1's precedent from the Branches plan).
- MSW handlers intercept by **path only** (wildcard origin, e.g. `http.get('*/service-orders', ...)`).
- Every test file that transitively imports `@/client/api.ts` must mock `@/config/firebase` (`vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))`).
- Any test file mocking `@/hooks/auth` must also mock `@/config/firebase` (the same transitive-import reason) — `vi.mock('@/config/firebase', () => ({ auth: {} }))`, matching `ProtectedRoute.test.tsx`'s established pattern.
- File upload is **fully mocked** everywhere in this plan — no real Firebase Storage calls. Only a selected `File`'s `.name` is ever used.
- Out of scope: Admin/Orto queue or list pages (their OS Detail route is reachable only by direct URL in this plan), the branch-selector card redesign, real backend integration, credit *purchase*.
- Commit after each task.

---

## File Structure Overview

```
src/
  @types/
    ServiceOrder.ts                              # revised type (Task 1)
    index.ts                                      # barrel update (Task 1)
  utils/
    serviceOrderStatus.ts, .test.ts               # getCenterStatusLabel (Task 1)
  mocks/
    data/serviceOrders.ts                         # fixture + reset fn (Task 1)
    handlers/serviceOrders.ts                     # GET list/detail, POST (decrements credit), PATCH (Task 1)
    handlers/index.ts                             # + serviceOrdersHandlers (Task 1)
  shared/api/
    createResourceHooks.test.tsx                  # fixed to match revised ServiceOrder shape (Task 1)
    ServiceOrders/
      index.ts                                     # serviceOrderHooks, useMarkServiceOrderViewed, useSendReportMutation (Task 2)
      index.test.tsx                                # tests for the two hand-written hooks (Task 2)
  pages/
    Centro/ServiceOrders/
      index.tsx                                    # Service Orders list page, replaces Placeholder (Task 3)
      index.test.tsx                                # tests (Task 3)
      Nova/
        index.tsx                                   # New Service Order form page (Task 4)
        index.test.tsx                               # tests (Task 4)
    ServiceOrders/Detail/
      index.tsx                                     # shared OS Detail page, mounted at 3 routes (Task 5)
      index.test.tsx                                 # tests, role-mocked (Task 5)
  routes/
    index.tsx                                       # + 4 new routes (Task 6)
```

---

### Task 1: Domain model + mock data

**Files:**
- Modify: `src/@types/ServiceOrder.ts`
- Modify: `src/@types/index.ts`
- Modify: `src/shared/api/createResourceHooks.test.tsx`
- Create: `src/utils/serviceOrderStatus.ts`
- Test: `src/utils/serviceOrderStatus.test.ts`
- Create: `src/mocks/data/serviceOrders.ts`
- Create: `src/mocks/handlers/serviceOrders.ts`
- Modify: `src/mocks/handlers/index.ts`

**Interfaces:**
- Produces: revised `ServiceOrder`, `CreateServiceOrderInput`, `ServiceOrderFiles`, `Dentition`, `PlanningOpinion` types from `@/@types`. `getCenterStatusLabel(status: ServiceOrderStatus): 'Enviado' | 'Respondido'` from `@/utils/serviceOrderStatus`. `serviceOrdersFixture: ServiceOrder[]`, `resetServiceOrdersFixture(): void` from `@/mocks/data/serviceOrders`. `serviceOrdersHandlers: HttpHandler[]` from `@/mocks/handlers/serviceOrders`. All consumed by Tasks 2-5.
- **Breaking change:** `ServiceOrder.orthodontistId` is removed (replaced by `orthodontistName`/`orthodontistEmail`), and `reportUrl?` is removed (replaced by `diagnosticReportUrl?`/`treatmentPlanReportUrl?`). The only existing file referencing the old shape is `src/shared/api/createResourceHooks.test.tsx` (verified by grep) — Step 2 below fixes it in the same commit so the tree stays green.

- [ ] **Step 1: Revise `src/@types/ServiceOrder.ts`**

```ts
export type ServiceOrderStatus = 'aguardando_analise' | 'em_analise' | 'concluida'
export type Dentition = 'permanente' | 'mista' | 'decidua'
export type PlanningOpinion = 'ortodontico' | 'orto_cirurgico' | 'ortopedico'

export interface ServiceOrderFiles {
  upperArchScan: string
  lowerArchScan: string
  cephalometric: string
}

export interface ServiceOrder {
  id: string
  number: string
  branchId: string
  orthodontistName: string
  orthodontistEmail: string
  dentition: Dentition
  planningOpinion: PlanningOpinion
  status: ServiceOrderStatus
  adminChanged: boolean
  files: ServiceOrderFiles
  diagnosticReportUrl?: string
  treatmentPlanReportUrl?: string
  createdAt: string
}

export interface CreateServiceOrderInput {
  number: string
  branchId: string
  orthodontistName: string
  orthodontistEmail: string
  dentition: Dentition
  planningOpinion: PlanningOpinion
  files: ServiceOrderFiles
}
```

- [ ] **Step 2: Update the barrel export in `src/@types/index.ts`**

```ts
export type { Role } from './Role'
export type { User } from './User'
export type { DocumentationCenter } from './DocumentationCenter'
export type { Branch, CreateBranchInput } from './Branch'
export type {
  ServiceOrder,
  ServiceOrderStatus,
  Dentition,
  PlanningOpinion,
  ServiceOrderFiles,
  CreateServiceOrderInput,
} from './ServiceOrder'
```

- [ ] **Step 3: Fix `src/shared/api/createResourceHooks.test.tsx` to match the revised type**

In the `describe('createResourceHooks — generalizes to a Service Orders-shaped resource', ...)` block, replace the two literal `ServiceOrder`-shaped objects. First, the `http.get('*/service-orders', ...)` handler's fixture array:

```ts
  http.get('*/service-orders', () =>
    HttpResponse.json<ServiceOrder[]>([
      {
        id: 'os-1',
        number: 'OS-0001',
        branchId: 'branch-1',
        orthodontistName: 'Dra. Beatriz Nogueira',
        orthodontistEmail: 'beatriz.nogueira@clinica.com.br',
        dentition: 'permanente',
        planningOpinion: 'ortodontico',
        status: 'aguardando_analise',
        adminChanged: false,
        files: {
          upperArchScan: 'arco_superior.stl',
          lowerArchScan: 'arco_inferior.stl',
          cephalometric: 'telerradiografia.jpg',
        },
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ]),
  ),
```

Second, the `it('useCreate accepts a ServiceOrder-shaped input and posts it', ...)` test's `mutate` call:

```ts
    result.current.mutate({
      number: 'OS-0002',
      branchId: 'branch-1',
      orthodontistName: 'Dr. Rafael Tomizawa',
      orthodontistEmail: 'rafael.tomizawa@clinica.com.br',
      dentition: 'permanente',
      planningOpinion: 'ortodontico',
      status: 'aguardando_analise',
      adminChanged: false,
      files: {
        upperArchScan: 'arco_superior.stl',
        lowerArchScan: 'arco_inferior.stl',
        cephalometric: 'telerradiografia.jpg',
      },
    })
```

Leave everything else in this file (the `Widget`-shaped `describe` block, the `type CreateServiceOrderInput = Omit<ServiceOrder, 'id' | 'createdAt'>` local alias, both `it` block titles) unchanged.

- [ ] **Step 4: Write the failing test for `getCenterStatusLabel`**

```ts
// src/utils/serviceOrderStatus.test.ts
import { describe, it, expect } from 'vitest'
import { getCenterStatusLabel } from './serviceOrderStatus'

describe('getCenterStatusLabel', () => {
  it('maps aguardando_analise to Enviado', () => {
    expect(getCenterStatusLabel('aguardando_analise')).toBe('Enviado')
  })

  it('maps em_analise to Enviado', () => {
    expect(getCenterStatusLabel('em_analise')).toBe('Enviado')
  })

  it('maps concluida to Respondido', () => {
    expect(getCenterStatusLabel('concluida')).toBe('Respondido')
  })
})
```

- [ ] **Step 5: Run it to confirm it fails**

```bash
npx vitest run src/utils/serviceOrderStatus.test.ts
```

Expected: FAIL — `serviceOrderStatus.ts` does not exist.

- [ ] **Step 6: Implement `getCenterStatusLabel`**

```ts
// src/utils/serviceOrderStatus.ts
import type { ServiceOrderStatus } from '@/@types'

export function getCenterStatusLabel(status: ServiceOrderStatus): 'Enviado' | 'Respondido' {
  return status === 'concluida' ? 'Respondido' : 'Enviado'
}
```

- [ ] **Step 7: Run the test to confirm it passes**

```bash
npx vitest run src/utils/serviceOrderStatus.test.ts
```

Expected: PASS — all 3 cases succeed.

- [ ] **Step 8: Write `src/mocks/data/serviceOrders.ts`**

```ts
import type { ServiceOrder } from '@/@types'

const initialServiceOrders: ServiceOrder[] = [
  {
    id: 'os-1',
    number: 'OS-04821',
    branchId: 'branch-1',
    orthodontistName: 'Dra. Beatriz Nogueira',
    orthodontistEmail: 'beatriz.nogueira@clinica.com.br',
    dentition: 'permanente',
    planningOpinion: 'ortodontico',
    status: 'concluida',
    adminChanged: true,
    files: {
      upperArchScan: 'escaneamento_arco_superior.stl',
      lowerArchScan: 'escaneamento_arco_inferior.stl',
      cephalometric: 'telerradiografia_perfil.jpg',
    },
    diagnosticReportUrl: 'https://example.com/reports/os-1-diagnostico.pdf',
    treatmentPlanReportUrl: 'https://example.com/reports/os-1-plano.pdf',
    createdAt: '2026-07-28T10:00:00.000Z',
  },
  {
    id: 'os-2',
    number: 'OS-04820',
    branchId: 'branch-1',
    orthodontistName: 'Dr. Rafael Tomizawa',
    orthodontistEmail: 'rafael.tomizawa@clinica.com.br',
    dentition: 'permanente',
    planningOpinion: 'orto_cirurgico',
    status: 'aguardando_analise',
    adminChanged: false,
    files: {
      upperArchScan: 'escaneamento_arco_superior.stl',
      lowerArchScan: 'escaneamento_arco_inferior.stl',
      cephalometric: 'telerradiografia_perfil.jpg',
    },
    createdAt: '2026-07-27T10:00:00.000Z',
  },
  {
    id: 'os-3',
    number: 'OS-04817',
    branchId: 'branch-2',
    orthodontistName: 'Dra. Fernanda Reis',
    orthodontistEmail: 'fernanda.reis@clinica.com.br',
    dentition: 'permanente',
    planningOpinion: 'ortodontico',
    status: 'em_analise',
    adminChanged: false,
    files: {
      upperArchScan: 'escaneamento_arco_superior.stl',
      lowerArchScan: 'escaneamento_arco_inferior.stl',
      cephalometric: 'telerradiografia_perfil.jpg',
    },
    createdAt: '2026-07-23T10:00:00.000Z',
  },
]

export const serviceOrdersFixture: ServiceOrder[] = initialServiceOrders.map((os) => ({
  ...os,
  files: { ...os.files },
}))

// The POST/PATCH handlers mutate this shared array. Tests that create or
// update a service order must call this in afterEach to restore the seeded
// state for later tests in the same file.
export function resetServiceOrdersFixture() {
  serviceOrdersFixture.length = 0
  serviceOrdersFixture.push(
    ...initialServiceOrders.map((os) => ({ ...os, files: { ...os.files } })),
  )
}
```

Note: `branchId` values (`'branch-1'`, `'branch-2'`) match the ids already seeded in `src/mocks/data/branches.ts`, so the two fixtures link up realistically.

- [ ] **Step 9: Write `src/mocks/handlers/serviceOrders.ts`**

```ts
import { http, HttpResponse } from 'msw'
import type { CreateServiceOrderInput, ServiceOrder } from '@/@types'
import { serviceOrdersFixture } from '../data/serviceOrders'
import { branchesFixture } from '../data/branches'

export const serviceOrdersHandlers = [
  http.get('*/service-orders', ({ request }) => {
    const url = new URL(request.url)
    const branchId = url.searchParams.get('branchId')
    const results = branchId
      ? serviceOrdersFixture.filter((os) => os.branchId === branchId)
      : serviceOrdersFixture
    return HttpResponse.json(results)
  }),

  http.get('*/service-orders/:id', ({ params }) => {
    const found = serviceOrdersFixture.find((os) => os.id === params.id)
    if (!found) return new HttpResponse(null, { status: 404 })
    return HttpResponse.json(found)
  }),

  http.post('*/service-orders', async ({ request }) => {
    const input = (await request.json()) as CreateServiceOrderInput
    const created: ServiceOrder = {
      id: `os-${crypto.randomUUID()}`,
      status: 'aguardando_analise',
      adminChanged: false,
      createdAt: new Date().toISOString(),
      ...input,
    }
    serviceOrdersFixture.push(created)

    const branch = branchesFixture.find((b) => b.id === input.branchId)
    if (branch) branch.creditBalance -= 1

    return HttpResponse.json(created, { status: 201 })
  }),

  http.patch('*/service-orders/:id', async ({ params, request }) => {
    const found = serviceOrdersFixture.find((os) => os.id === params.id)
    if (!found) return new HttpResponse(null, { status: 404 })
    const updates = (await request.json()) as Partial<ServiceOrder>
    Object.assign(found, updates)
    return HttpResponse.json(found)
  }),
]
```

- [ ] **Step 10: Register the new handlers in `src/mocks/handlers/index.ts`**

```ts
import { branchesHandlers } from './branches'
import { serviceOrdersHandlers } from './serviceOrders'

export const handlers = [...branchesHandlers, ...serviceOrdersHandlers]
```

- [ ] **Step 11: Verify the project builds and lints, and the full suite still passes**

```bash
npm run build
npm run lint
npm test
```

Expected: all three exit 0. (`npm run build` failing here would mean Step 3's fix to `createResourceHooks.test.tsx` missed something — re-check it against the revised type.)

- [ ] **Step 12: Commit**

```bash
git add -A
git commit -m "feat: revise ServiceOrder type and add mock data/handlers"
```

---

### Task 2: `serviceOrderHooks` + view-tracking + report-send hooks

**Files:**
- Create: `src/shared/api/ServiceOrders/index.ts` (replaces `.gitkeep`)
- Test: `src/shared/api/ServiceOrders/index.test.tsx`

**Interfaces:**
- Consumes: `createResourceHooks` (existing), `ServiceOrder`/`CreateServiceOrderInput` (Task 1), `serviceOrdersHandlers`/`serviceOrdersFixture`/`resetServiceOrdersFixture` (Task 1).
- Produces: `serviceOrderHooks: { keys, useList, useGet, useCreate, useUpdate, useDelete }` (the standard factory shape). `useMarkServiceOrderViewed(): UseMutationResult<ServiceOrder, unknown, string>` — takes an OS id, PATCHes `{ adminChanged: false }`, **no toast**. `useSendReportMutation(): UseMutationResult<ServiceOrder, unknown, { id: string; diagnosticReportUrl: string; treatmentPlanReportUrl: string }>` — PATCHes both report URLs + `status: 'concluida'` + `adminChanged: true`, with a success/error toast. Consumed by Tasks 3, 4, 5.
- **Design note:** the generic factory's `useUpdate()` always shows a success toast (`"Atualização de X realizada com sucesso."` — see `createResourceHooks.ts`). That's wrong for the "silent" view-clears-badge behavior described in the spec (it must not toast on every page load), so `useMarkServiceOrderViewed` is a small hand-written `useMutation` calling `api()` directly, not a thin wrapper over `serviceOrderHooks.useUpdate()`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/shared/api/ServiceOrders/index.test.tsx
import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { setupServer } from 'msw/node'
import { toast } from 'sonner'
import { useMarkServiceOrderViewed, useSendReportMutation } from './index'
import { serviceOrdersHandlers } from '@/mocks/handlers/serviceOrders'
import { serviceOrdersFixture, resetServiceOrdersFixture } from '@/mocks/data/serviceOrders'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const server = setupServer(...serviceOrdersHandlers)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  resetServiceOrdersFixture()
  vi.mocked(toast.success).mockReset()
  vi.mocked(toast.error).mockReset()
})
afterAll(() => server.close())

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

describe('useMarkServiceOrderViewed', () => {
  it('clears adminChanged without showing a toast', async () => {
    const target = serviceOrdersFixture.find((os) => os.adminChanged)
    if (!target) throw new Error('fixture must seed at least one adminChanged OS')

    const { result } = renderHook(() => useMarkServiceOrderViewed(), { wrapper: createWrapper() })

    result.current.mutate(target.id)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data?.adminChanged).toBe(false)
    expect(toast.success).not.toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })
})

describe('useSendReportMutation', () => {
  it('attaches both reports, marks the OS concluded and changed, and toasts success', async () => {
    const target = serviceOrdersFixture.find((os) => os.status !== 'concluida')
    if (!target) throw new Error('fixture must seed at least one non-concluded OS')

    const { result } = renderHook(() => useSendReportMutation(), { wrapper: createWrapper() })

    result.current.mutate({
      id: target.id,
      diagnosticReportUrl: 'https://example.com/diag.pdf',
      treatmentPlanReportUrl: 'https://example.com/plano.pdf',
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data?.status).toBe('concluida')
    expect(result.current.data?.adminChanged).toBe(true)
    expect(result.current.data?.diagnosticReportUrl).toBe('https://example.com/diag.pdf')
    expect(toast.success).toHaveBeenCalledWith('Relatórios enviados com sucesso.')
  })
})
```

- [ ] **Step 2: Run it to confirm it fails**

```bash
npx vitest run src/shared/api/ServiceOrders/index.test.tsx
```

Expected: FAIL — `src/shared/api/ServiceOrders/index.ts` does not exist (only the `.gitkeep`).

- [ ] **Step 3: Implement `src/shared/api/ServiceOrders/index.ts`, deleting the `.gitkeep`**

```ts
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { createResourceHooks } from '@/shared/api/createResourceHooks'
import { api } from '@/client/api'
import type { ServiceOrder, CreateServiceOrderInput } from '@/@types'

export const serviceOrderHooks = createResourceHooks<ServiceOrder, CreateServiceOrderInput>(
  'service-orders',
  { entityLabel: 'Ordem de Serviço' },
)

// Silent variant of serviceOrderHooks.useUpdate(): clears the "not viewed"
// flag when a Centro/Orto user opens an OS detail page. No toast — this
// happens automatically on page load, not as a result of a user action.
export function useMarkServiceOrderViewed() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      api<ServiceOrder>(`/service-orders/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ adminChanged: false }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: serviceOrderHooks.keys.all })
    },
  })
}

interface SendReportInput {
  id: string
  diagnosticReportUrl: string
  treatmentPlanReportUrl: string
}

// Admin-only: attaches both report files, marks the OS concluded, and flags
// it as changed so the Center sees a "Não visualizado" badge on the list.
export function useSendReportMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, diagnosticReportUrl, treatmentPlanReportUrl }: SendReportInput) =>
      api<ServiceOrder>(`/service-orders/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          diagnosticReportUrl,
          treatmentPlanReportUrl,
          status: 'concluida',
          adminChanged: true,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: serviceOrderHooks.keys.all })
      toast.success('Relatórios enviados com sucesso.')
    },
    onError: () => {
      toast.error('Não foi possível enviar os relatórios.')
    },
  })
}
```

```bash
rm src/shared/api/ServiceOrders/.gitkeep
```

- [ ] **Step 4: Run the test to confirm it passes**

```bash
npx vitest run src/shared/api/ServiceOrders/index.test.tsx
```

Expected: PASS — both cases succeed.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add serviceOrderHooks, view-tracking, and report-send mutations"
```

---

### Task 3: Service Orders page (`/centro/ordens-de-servico`)

**Files:**
- Modify: `src/pages/Centro/ServiceOrders/index.tsx` (replaces the `Placeholder`)
- Test: `src/pages/Centro/ServiceOrders/index.test.tsx`

**Interfaces:**
- Consumes: `branchHooks` (existing), `serviceOrderHooks` (Task 2), `getCenterStatusLabel` (Task 1).
- Produces: default export `CentroServiceOrdersPage()` — the route `/centro/ordens-de-servico` already points here via `src/routes/index.tsx` (no route changes needed).

- [ ] **Step 1: Write the failing test**

```tsx
// src/pages/Centro/ServiceOrders/index.test.tsx
import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { setupServer } from 'msw/node'
import CentroServiceOrdersPage from './index'
import { branchesHandlers } from '@/mocks/handlers/branches'
import { serviceOrdersHandlers } from '@/mocks/handlers/serviceOrders'
import { branchesFixture, resetBranchesFixture } from '@/mocks/data/branches'
import { serviceOrdersFixture, resetServiceOrdersFixture } from '@/mocks/data/serviceOrders'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))

const server = setupServer(...branchesHandlers, ...serviceOrdersHandlers)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  resetBranchesFixture()
  resetServiceOrdersFixture()
})
afterAll(() => server.close())

function renderPage(initialPath = '/centro/ordens-de-servico') {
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

    const firstBranchOrder = serviceOrdersFixture.find(
      (os) => os.branchId === branchesFixture[0].id,
    )!
    await waitFor(() => expect(screen.getByText(firstBranchOrder.number)).toBeInTheDocument())

    const otherBranchOrder = serviceOrdersFixture.find(
      (os) => os.branchId !== branchesFixture[0].id,
    )
    if (otherBranchOrder) {
      expect(screen.queryByText(otherBranchOrder.number)).not.toBeInTheDocument()
    }
  })

  it('shows the credits available for the selected branch', async () => {
    renderPage()

    await waitFor(() =>
      expect(screen.getByText(String(branchesFixture[0].creditBalance))).toBeInTheDocument(),
    )
  })

  it('shows a "Não visualizado" badge for orders admin has changed', async () => {
    renderPage()

    const changed = serviceOrdersFixture.find(
      (os) => os.branchId === branchesFixture[0].id && os.adminChanged,
    )
    if (!changed) throw new Error('fixture must seed an adminChanged OS on the first branch')

    await waitFor(() => expect(screen.getByText(changed.number)).toBeInTheDocument())
    expect(screen.getAllByText('Não visualizado').length).toBeGreaterThan(0)
  })

  it('switches branches via the selector and reloads the list', async () => {
    const user = userEvent.setup()
    renderPage()

    const firstBranchOrder = serviceOrdersFixture.find(
      (os) => os.branchId === branchesFixture[0].id,
    )!
    await waitFor(() => expect(screen.getByText(firstBranchOrder.number)).toBeInTheDocument())

    await user.selectOptions(screen.getByLabelText('Filial:'), branchesFixture[1].id)

    const secondBranchOrder = serviceOrdersFixture.find(
      (os) => os.branchId === branchesFixture[1].id,
    )
    if (secondBranchOrder) {
      await waitFor(() => expect(screen.getByText(secondBranchOrder.number)).toBeInTheDocument())
    }
    expect(screen.queryByText(firstBranchOrder.number)).not.toBeInTheDocument()
  })

  it('links "Ver" to the correct OS detail path', async () => {
    renderPage()

    const target = serviceOrdersFixture.find((os) => os.branchId === branchesFixture[0].id)!
    await waitFor(() => expect(screen.getByText(target.number)).toBeInTheDocument())

    const row = screen.getByText(target.number).closest('tr')!
    expect(within(row).getByRole('link', { name: 'Ver' })).toHaveAttribute(
      'href',
      `/centro/ordens-de-servico/${target.id}`,
    )
  })
})
```

- [ ] **Step 2: Run it to confirm it fails**

```bash
npx vitest run src/pages/Centro/ServiceOrders/index.test.tsx
```

Expected: FAIL — the page still renders the `Placeholder`, none of the assertions find real content.

- [ ] **Step 3: Implement `src/pages/Centro/ServiceOrders/index.tsx`, replacing the `Placeholder`**

```tsx
import type { ChangeEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { branchHooks } from '@/shared/api/Branches'
import { serviceOrderHooks } from '@/shared/api/ServiceOrders'
import { getCenterStatusLabel } from '@/utils/serviceOrderStatus'

export default function CentroServiceOrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { data: branches } = branchHooks.useList()

  const branchIdParam = searchParams.get('branchId')
  const selectedBranchId = branchIdParam ?? branches?.[0]?.id
  const selectedBranch = branches?.find((branch) => branch.id === selectedBranchId)

  const {
    data: serviceOrders,
    isLoading,
    isError,
  } = serviceOrderHooks.useList(selectedBranchId ? { branchId: selectedBranchId } : undefined)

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
                  {os.number}
                </td>
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">
                  {os.orthodontistName}
                </td>
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">
                  {new Date(os.createdAt).toLocaleDateString('pt-BR')}
                </td>
                <td className="px-4 py-2">
                  <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                    {getCenterStatusLabel(os.status)}
                  </span>
                  {os.adminChanged && (
                    <span className="ml-2 rounded-full bg-amber-100 px-2 py-1 text-xs font-medium text-amber-800 dark:bg-amber-900 dark:text-amber-300">
                      Não visualizado
                    </span>
                  )}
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

- [ ] **Step 4: Run the test to confirm it passes**

```bash
npx vitest run src/pages/Centro/ServiceOrders/index.test.tsx
```

Expected: PASS — all 5 cases succeed.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: build Service Orders list page"
```

---

### Task 4: New Service Order page (`/centro/ordens-de-servico/nova`)

**Files:**
- Create: `src/pages/Centro/ServiceOrders/Nova/index.tsx`
- Test: `src/pages/Centro/ServiceOrders/Nova/index.test.tsx`

**Interfaces:**
- Consumes: `branchHooks` (existing), `serviceOrderHooks` (Task 2), `Input` (existing, `@/components/Form/Input`).
- Produces: default export `NewServiceOrderPage()`. Task 6 wires the route `/centro/ordens-de-servico/nova` to it.

- [ ] **Step 1: Write the failing test**

```tsx
// src/pages/Centro/ServiceOrders/Nova/index.test.tsx
import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Routes, Route } from 'react-router'
import { setupServer } from 'msw/node'
import NewServiceOrderPage from './index'
import { branchesHandlers } from '@/mocks/handlers/branches'
import { serviceOrdersHandlers } from '@/mocks/handlers/serviceOrders'
import { branchesFixture, resetBranchesFixture } from '@/mocks/data/branches'
import { serviceOrdersFixture, resetServiceOrdersFixture } from '@/mocks/data/serviceOrders'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const server = setupServer(...branchesHandlers, ...serviceOrdersHandlers)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  resetBranchesFixture()
  resetServiceOrdersFixture()
})
afterAll(() => server.close())

function renderPage(branchId: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/centro/ordens-de-servico/nova?branchId=${branchId}`]}>
        <Routes>
          <Route path="/centro/ordens-de-servico/nova" element={<NewServiceOrderPage />} />
          <Route path="/centro/ordens-de-servico" element={<div>lista de ordens</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function makeFile(name: string) {
  return new File(['conteudo'], name, { type: 'application/octet-stream' })
}

describe('NewServiceOrderPage', () => {
  it('shows a validation error when required fields are missing on submit', async () => {
    const user = userEvent.setup()
    renderPage(branchesFixture[0].id)

    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('Informe o nome do ortodontista.')).toBeInTheDocument()
  })

  it('disables submit and shows a message when the branch has no credits', async () => {
    branchesFixture[0].creditBalance = 0
    renderPage(branchesFixture[0].id)

    await waitFor(() =>
      expect(screen.getByText('Sem créditos disponíveis nesta filial.')).toBeInTheDocument(),
    )
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()
  })

  it('creates the service order, deducts a credit, and returns to the list', async () => {
    const user = userEvent.setup()
    const startingCredits = branchesFixture[0].creditBalance
    renderPage(branchesFixture[0].id)

    await user.type(screen.getByLabelText('Nome do Ortodontista'), 'Dra. Ana Souza')
    await user.type(screen.getByLabelText('Email do Ortodontista'), 'ana.souza@clinica.com.br')
    await user.type(screen.getByLabelText('Ordem de Serviço / Número / Registro'), 'OS-09999')
    await user.click(screen.getByRole('radio', { name: 'Orto-cirúrgico' }))
    await user.upload(
      screen.getByLabelText('Envio do escaneamento do arco superior'),
      makeFile('superior.stl'),
    )
    await user.upload(
      screen.getByLabelText('Envio do escaneamento do arco inferior'),
      makeFile('inferior.stl'),
    )
    await user.upload(
      screen.getByLabelText('Envio telerradiografia de perfil'),
      makeFile('perfil.jpg'),
    )

    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('lista de ordens')).toBeInTheDocument()

    const created = serviceOrdersFixture.find((os) => os.number === 'OS-09999')
    expect(created).toBeDefined()
    expect(created?.orthodontistName).toBe('Dra. Ana Souza')
    expect(created?.planningOpinion).toBe('orto_cirurgico')
    expect(created?.files.upperArchScan).toBe('superior.stl')

    const branch = branchesFixture.find((b) => b.id === branchesFixture[0].id)
    expect(branch?.creditBalance).toBe(startingCredits - 1)
  })
})
```

- [ ] **Step 2: Run it to confirm it fails**

```bash
npx vitest run src/pages/Centro/ServiceOrders/Nova/index.test.tsx
```

Expected: FAIL — `src/pages/Centro/ServiceOrders/Nova/index.tsx` does not exist.

- [ ] **Step 3: Implement `src/pages/Centro/ServiceOrders/Nova/index.tsx`**

```tsx
import { useNavigate, useSearchParams } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { branchHooks } from '@/shared/api/Branches'
import { serviceOrderHooks } from '@/shared/api/ServiceOrders'
import Input from '@/components/Form/Input'

const newServiceOrderSchema = z.object({
  orthodontistName: z.string().min(1, 'Informe o nome do ortodontista.'),
  orthodontistEmail: z
    .string()
    .min(1, 'Informe o e-mail do ortodontista.')
    .email('E-mail inválido.'),
  number: z.string().min(1, 'Informe o número da ordem de serviço.'),
  planningOpinion: z.enum(['ortodontico', 'orto_cirurgico', 'ortopedico']),
  upperArchScan: z
    .instanceof(FileList)
    .refine((files) => files.length > 0, 'Envie o escaneamento do arco superior.'),
  lowerArchScan: z
    .instanceof(FileList)
    .refine((files) => files.length > 0, 'Envie o escaneamento do arco inferior.'),
  cephalometric: z
    .instanceof(FileList)
    .refine((files) => files.length > 0, 'Envie a telerradiografia de perfil.'),
})

type NewServiceOrderFormValues = z.infer<typeof newServiceOrderSchema>

export default function NewServiceOrderPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const branchId = searchParams.get('branchId') ?? ''

  const { data: branches } = branchHooks.useList()
  const branch = branches?.find((b) => b.id === branchId)
  const hasCredits = (branch?.creditBalance ?? 0) > 0

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<NewServiceOrderFormValues>({
    resolver: zodResolver(newServiceOrderSchema),
    defaultValues: { planningOpinion: 'ortodontico' },
  })
  const { mutate, isPending } = serviceOrderHooks.useCreate()

  function onSubmit(values: NewServiceOrderFormValues) {
    mutate(
      {
        number: values.number,
        branchId,
        orthodontistName: values.orthodontistName,
        orthodontistEmail: values.orthodontistEmail,
        dentition: 'permanente',
        planningOpinion: values.planningOpinion,
        files: {
          upperArchScan: values.upperArchScan[0].name,
          lowerArchScan: values.lowerArchScan[0].name,
          cephalometric: values.cephalometric[0].name,
        },
      },
      { onSuccess: () => navigate(`/centro/ordens-de-servico?branchId=${branchId}`) },
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
          Assistente Automático - Perfil centro de documentação
        </h1>
        <p className="text-sm text-gray-600 dark:text-gray-400">{branch?.name}</p>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Para cada nova solicitação será consumido 1 crédito.
        </p>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="flex flex-col gap-6 rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800"
      >
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          Nova Solicitação
        </h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Nome do Ortodontista"
            {...register('orthodontistName')}
            error={errors.orthodontistName?.message}
          />
          <Input
            label="Email do Ortodontista"
            type="email"
            {...register('orthodontistEmail')}
            error={errors.orthodontistEmail?.message}
          />
        </div>

        <Input
          label="Ordem de Serviço / Número / Registro"
          {...register('number')}
          error={errors.number?.message}
        />

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-gray-700 dark:text-gray-300">
            Dentição
          </legend>
          <div className="flex flex-wrap gap-4 text-sm text-gray-700 dark:text-gray-300">
            <label className="flex items-center gap-2">
              <input type="radio" name="dentition" value="permanente" defaultChecked />
              Permanente
            </label>
            <label className="flex items-center gap-2 text-gray-400 dark:text-gray-500">
              <input type="radio" name="dentition" value="mista" disabled />
              Mista <span className="text-xs">(Em Breve)</span>
            </label>
            <label className="flex items-center gap-2 text-gray-400 dark:text-gray-500">
              <input type="radio" name="dentition" value="decidua" disabled />
              Decídua <span className="text-xs">(Em Breve)</span>
            </label>
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-gray-700 dark:text-gray-300">
            Selecione a opção de opinião de planejamento desejada
            <span className="ml-1 text-xs text-gray-500 dark:text-gray-400">
              (apenas pacientes na dentição permanente completa)
            </span>
          </legend>
          <div className="flex flex-wrap gap-4 text-sm text-gray-700 dark:text-gray-300">
            <label className="flex items-center gap-2">
              <input type="radio" value="ortodontico" {...register('planningOpinion')} />
              Ortodôntico
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" value="orto_cirurgico" {...register('planningOpinion')} />
              Orto-cirúrgico
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" value="ortopedico" {...register('planningOpinion')} />
              Ortopédico
            </label>
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="upperArchScan"
              className="text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Envio do escaneamento do arco superior
            </label>
            <input id="upperArchScan" type="file" {...register('upperArchScan')} />
            {errors.upperArchScan && (
              <p className="text-xs text-red-500">{errors.upperArchScan.message}</p>
            )}
          </div>
          <div className="flex flex-col gap-1">
            <label
              htmlFor="lowerArchScan"
              className="text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Envio do escaneamento do arco inferior
            </label>
            <input id="lowerArchScan" type="file" {...register('lowerArchScan')} />
            {errors.lowerArchScan && (
              <p className="text-xs text-red-500">{errors.lowerArchScan.message}</p>
            )}
          </div>
          <div className="flex flex-col gap-1">
            <label
              htmlFor="cephalometric"
              className="text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Envio telerradiografia de perfil
            </label>
            <input id="cephalometric" type="file" {...register('cephalometric')} />
            {errors.cephalometric && (
              <p className="text-xs text-red-500">{errors.cephalometric.message}</p>
            )}
          </div>
        </div>

        {!hasCredits && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Sem créditos disponíveis nesta filial.
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="submit"
            disabled={!hasCredits || isPending}
            className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600 disabled:opacity-50"
          >
            {isPending ? 'Enviando...' : 'Enviar'}
          </button>
        </div>
      </form>
    </div>
  )
}
```

- [ ] **Step 4: Run the test to confirm it passes**

```bash
npx vitest run src/pages/Centro/ServiceOrders/Nova/index.test.tsx
```

Expected: PASS — all 3 cases succeed.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: build New Service Order form page"
```

---

### Task 5: OS Detail page (shared, role-gated)

**Files:**
- Create: `src/pages/ServiceOrders/Detail/index.tsx`
- Test: `src/pages/ServiceOrders/Detail/index.test.tsx`

**Interfaces:**
- Consumes: `useAuth` (existing), `branchHooks` (existing), `serviceOrderHooks`/`useMarkServiceOrderViewed`/`useSendReportMutation` (Task 2).
- Produces: default export `ServiceOrderDetailPage()`. Task 6 mounts it at three routes: `/centro/ordens-de-servico/:id`, `/orto/:id`, `/admin/relatorios/:id`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/pages/ServiceOrders/Detail/index.test.tsx
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Routes, Route } from 'react-router'
import { setupServer } from 'msw/node'
import ServiceOrderDetailPage from './index'
import { useAuth } from '@/hooks/auth'
import { branchesHandlers } from '@/mocks/handlers/branches'
import { serviceOrdersHandlers } from '@/mocks/handlers/serviceOrders'
import { resetBranchesFixture } from '@/mocks/data/branches'
import { serviceOrdersFixture, resetServiceOrdersFixture } from '@/mocks/data/serviceOrders'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

const server = setupServer(...branchesHandlers, ...serviceOrdersHandlers)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
beforeEach(() => {
  mockedUseAuth.mockReset()
})
afterEach(() => {
  server.resetHandlers()
  resetBranchesFixture()
  resetServiceOrdersFixture()
})
afterAll(() => server.close())

function mockRole(role: 'documentation_center' | 'orthodontist' | 'admin') {
  mockedUseAuth.mockReturnValue({
    user: { uid: '1' } as never,
    role,
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
}

function renderDetail(id: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/os/${id}`]}>
        <Routes>
          <Route path="/os/:id" element={<ServiceOrderDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('ServiceOrderDetailPage', () => {
  it('renders the read-only request data for any role', async () => {
    mockRole('documentation_center')
    const target = serviceOrdersFixture[0]
    renderDetail(target.id)

    await waitFor(() =>
      expect(screen.getByText(target.orthodontistName, { exact: false })).toBeInTheDocument(),
    )
    expect(screen.getByText(`📎 ${target.files.upperArchScan}`)).toBeInTheDocument()
  })

  it('shows the Admin report upload controls only for the admin role', async () => {
    mockRole('admin')
    const target = serviceOrdersFixture.find((os) => os.status !== 'concluida')!
    renderDetail(target.id)

    expect(await screen.findByRole('button', { name: 'Enviar Relatórios' })).toBeInTheDocument()
  })

  it('shows no upload control and an "aguardando análise" message for Centro/Orto before reports exist', async () => {
    mockRole('documentation_center')
    const target = serviceOrdersFixture.find((os) => os.status !== 'concluida')!
    renderDetail(target.id)

    await waitFor(() =>
      expect(screen.getByText(target.orthodontistName, { exact: false })).toBeInTheDocument(),
    )
    expect(screen.queryByRole('button', { name: 'Enviar Relatórios' })).not.toBeInTheDocument()
    expect(screen.getByText('Aguardando análise.')).toBeInTheDocument()
  })

  it('shows report links once reports are available', async () => {
    mockRole('orthodontist')
    const target = serviceOrdersFixture.find((os) => os.status === 'concluida')!
    renderDetail(target.id)

    expect(
      await screen.findByRole('link', { name: 'Relatório de sumário diagnóstico' }),
    ).toHaveAttribute('href', target.diagnosticReportUrl)
  })

  it('clears the "not visualized" flag when a Centro user opens a changed OS', async () => {
    mockRole('documentation_center')
    const target = serviceOrdersFixture.find((os) => os.adminChanged)!
    renderDetail(target.id)

    await waitFor(() => {
      const updated = serviceOrdersFixture.find((os) => os.id === target.id)
      expect(updated?.adminChanged).toBe(false)
    })
  })

  it('does not clear the flag when an admin opens a changed OS', async () => {
    mockRole('admin')
    const target = serviceOrdersFixture.find((os) => os.adminChanged)!
    renderDetail(target.id)

    await screen.findByRole('button', { name: 'Enviar Relatórios' })

    const updated = serviceOrdersFixture.find((os) => os.id === target.id)
    expect(updated?.adminChanged).toBe(true)
  })

  it('lets Admin attach both reports and mark the OS concluded', async () => {
    const user = userEvent.setup()
    mockRole('admin')
    const target = serviceOrdersFixture.find((os) => os.status !== 'concluida')!
    renderDetail(target.id)

    const diagnosticInput = await screen.findByLabelText(
      'Envio relatório segunda opinião de sumário diagnóstico',
    )
    const treatmentInput = screen.getByLabelText(
      'Envio relatório segunda opinião de plano de tratamento',
    )

    expect(screen.getByRole('button', { name: 'Enviar Relatórios' })).toBeDisabled()

    await user.upload(diagnosticInput, new File(['x'], 'diagnostico.pdf'))
    await user.upload(treatmentInput, new File(['x'], 'plano.pdf'))

    expect(screen.getByRole('button', { name: 'Enviar Relatórios' })).toBeEnabled()

    await user.click(screen.getByRole('button', { name: 'Enviar Relatórios' }))

    await waitFor(() => {
      const updated = serviceOrdersFixture.find((os) => os.id === target.id)
      expect(updated?.status).toBe('concluida')
      expect(updated?.diagnosticReportUrl).toBe('diagnostico.pdf')
    })
  })
})
```

- [ ] **Step 2: Run it to confirm it fails**

```bash
npx vitest run src/pages/ServiceOrders/Detail/index.test.tsx
```

Expected: FAIL — `src/pages/ServiceOrders/Detail/index.tsx` does not exist.

- [ ] **Step 3: Implement `src/pages/ServiceOrders/Detail/index.tsx`**

```tsx
import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { useAuth } from '@/hooks/auth'
import { branchHooks } from '@/shared/api/Branches'
import {
  serviceOrderHooks,
  useMarkServiceOrderViewed,
  useSendReportMutation,
} from '@/shared/api/ServiceOrders'
import { getCenterStatusLabel } from '@/utils/serviceOrderStatus'
import type { Dentition, PlanningOpinion } from '@/@types'

const DENTITION_LABEL: Record<Dentition, string> = {
  permanente: 'Permanente',
  mista: 'Mista',
  decidua: 'Decídua',
}

const PLANNING_OPINION_LABEL: Record<PlanningOpinion, string> = {
  ortodontico: 'Ortodôntico',
  orto_cirurgico: 'Orto-cirúrgico',
  ortopedico: 'Ortopédico',
}

export default function ServiceOrderDetailPage() {
  const { id = '' } = useParams()
  const { role } = useAuth()
  const { data: os, isLoading, isError } = serviceOrderHooks.useGet(id)
  const { data: branches } = branchHooks.useList()
  const { mutate: markViewed } = useMarkServiceOrderViewed()

  useEffect(() => {
    if (os && role !== 'admin' && os.adminChanged) {
      markViewed(os.id)
    }
  }, [os, role, markViewed])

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

  const branch = branches?.find((b) => b.id === os.branchId)

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
          Assistente Automático - {branch?.name ?? ''}
        </h1>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {os.orthodontistName} · {os.orthodontistEmail} · OS {os.number}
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
              {PLANNING_OPINION_LABEL[os.planningOpinion]}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              Enviado em
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">
              {new Date(os.createdAt).toLocaleDateString('pt-BR')}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              Status
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">
              {getCenterStatusLabel(os.status)}
            </dd>
          </div>
        </dl>
        <div className="mt-4 flex flex-wrap gap-2 text-sm text-gray-600 dark:text-gray-400">
          <span>📎 {os.files.upperArchScan}</span>
          <span>📎 {os.files.lowerArchScan}</span>
          <span>📎 {os.files.cephalometric}</span>
        </div>
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          Relatório de Programação
        </h2>
        {role === 'admin' ? (
          <AdminReportSection serviceOrderId={os.id} />
        ) : (
          <ReadOnlyReportSection
            diagnosticReportUrl={os.diagnosticReportUrl}
            treatmentPlanReportUrl={os.treatmentPlanReportUrl}
          />
        )}
      </div>
    </div>
  )
}

interface ReadOnlyReportSectionProps {
  diagnosticReportUrl?: string
  treatmentPlanReportUrl?: string
}

function ReadOnlyReportSection({
  diagnosticReportUrl,
  treatmentPlanReportUrl,
}: ReadOnlyReportSectionProps) {
  const hasReports = Boolean(diagnosticReportUrl && treatmentPlanReportUrl)

  if (!hasReports) {
    return <p className="mt-4 text-sm text-gray-500 dark:text-gray-400">Aguardando análise.</p>
  }

  return (
    <div className="mt-4 flex flex-col gap-2 text-sm">
      <a
        href={diagnosticReportUrl}
        target="_blank"
        rel="noreferrer"
        className="text-sky-600 hover:underline dark:text-sky-400"
      >
        Relatório de sumário diagnóstico
      </a>
      <a
        href={treatmentPlanReportUrl}
        target="_blank"
        rel="noreferrer"
        className="text-sky-600 hover:underline dark:text-sky-400"
      >
        Relatório de plano de tratamento
      </a>
    </div>
  )
}

function AdminReportSection({ serviceOrderId }: { serviceOrderId: string }) {
  const [diagnosticFile, setDiagnosticFile] = useState<File | null>(null)
  const [treatmentPlanFile, setTreatmentPlanFile] = useState<File | null>(null)
  const { mutate: sendReport, isPending } = useSendReportMutation()

  const canSend = Boolean(diagnosticFile && treatmentPlanFile)

  function handleSend() {
    if (!diagnosticFile || !treatmentPlanFile) return
    sendReport({
      id: serviceOrderId,
      diagnosticReportUrl: diagnosticFile.name,
      treatmentPlanReportUrl: treatmentPlanFile.name,
    })
  }

  return (
    <div className="mt-4 flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label
          htmlFor="diagnosticReport"
          className="text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          Envio relatório segunda opinião de sumário diagnóstico
        </label>
        <input
          id="diagnosticReport"
          type="file"
          onChange={(event) => setDiagnosticFile(event.target.files?.[0] ?? null)}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label
          htmlFor="treatmentPlanReport"
          className="text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          Envio relatório segunda opinião de plano de tratamento
        </label>
        <input
          id="treatmentPlanReport"
          type="file"
          onChange={(event) => setTreatmentPlanFile(event.target.files?.[0] ?? null)}
        />
      </div>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleSend}
          disabled={!canSend || isPending}
          className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600 disabled:opacity-50"
        >
          {isPending ? 'Enviando...' : 'Enviar Relatórios'}
        </button>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Run the test to confirm it passes**

```bash
npx vitest run src/pages/ServiceOrders/Detail/index.test.tsx
```

Expected: PASS — all 7 cases succeed.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: build shared role-gated OS Detail page"
```

---

### Task 6: Routing wiring + final verification

**Files:**
- Modify: `src/routes/index.tsx`

**Interfaces:**
- Consumes: `NewServiceOrderPage` (Task 4), `ServiceOrderDetailPage` (Task 5). Produces nothing new — this is the last task, closing out the plan.

- [ ] **Step 1: Add the new imports and routes to `src/routes/index.tsx`**

Add these imports alongside the existing ones:

```tsx
import NewServiceOrderPage from '@/pages/Centro/ServiceOrders/Nova'
import ServiceOrderDetailPage from '@/pages/ServiceOrders/Detail'
```

Update the three role-gated route blocks:

```tsx
      <Route element={<ProtectedRoute allowedRoles={['documentation_center']} />}>
        <Route element={<DefaultLayout />}>
          <Route path="/centro" element={<CentroOverviewPage />} />
          <Route path="/centro/ordens-de-servico" element={<CentroServiceOrdersPage />} />
          <Route path="/centro/ordens-de-servico/nova" element={<NewServiceOrderPage />} />
          <Route path="/centro/ordens-de-servico/:id" element={<ServiceOrderDetailPage />} />
          <Route path="/centro/ortodontistas" element={<CentroOrthodontistsPage />} />
          <Route path="/centro/filiais" element={<CentroBranchesPage />} />
          <Route path="/centro/configuracoes" element={<CentroSettingsPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['orthodontist']} />}>
        <Route element={<DefaultLayout />}>
          <Route path="/orto" element={<OrtoReportsPage />} />
          <Route path="/orto/:id" element={<ServiceOrderDetailPage />} />
          <Route path="/orto/configuracoes" element={<OrtoSettingsPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
        <Route element={<DefaultLayout />}>
          <Route path="/admin" element={<AdminQueuePage />} />
          <Route path="/admin/centros-de-documentacao" element={<AdminDocumentationCentersPage />} />
          <Route path="/admin/ortodontistas" element={<AdminOrthodontistsPage />} />
          <Route path="/admin/relatorios" element={<AdminReportsPage />} />
          <Route path="/admin/relatorios/:id" element={<ServiceOrderDetailPage />} />
          <Route path="/admin/configuracoes" element={<AdminSettingsPage />} />
        </Route>
      </Route>
```

(React Router ranks static path segments above dynamic `:id` segments automatically, so `/centro/ordens-de-servico/nova` matches correctly even though `/centro/ordens-de-servico/:id` is also declared — declaration order here is for readability, not correctness.)

- [ ] **Step 2: Run the full verification suite**

```bash
npm run lint
npm run build
npm test
```

Expected: all three exit 0 — zero ESLint warnings, a clean TypeScript build, and every test across all 6 tasks (plus the full pre-existing suite) passing.

- [ ] **Step 3: Manually smoke-test the new routes**

```bash
cp .env.example .env
npm run dev
```

With `VITE_USE_MOCKS=true` (already the `.env.example` default) and the dev server running, confirm in the browser (or via a quick `curl` against the served HTML shell) that the app still boots. Full manual role-based navigation isn't possible without a signed-in session in this environment — the automated tests in Tasks 3-5 are the primary verification for the new pages' behavior. Stop the dev server (Ctrl+C) and remove the `.env` you just created if it wasn't already present:

```bash
rm -f .env
```

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "feat: wire up Service Order flow routes"
```

---

## Plan Self-Review Notes

- **Spec coverage:** Section A (domain model/mock data) → Task 1. Section B (Service Orders page) → Task 3. Section C (New Service Order page) → Task 4. Section D (OS Detail page) → Task 5. Section E (testing strategy) → covered throughout Tasks 1-5, with routing/final verification in Task 6. Non-goals (real file upload, Admin/Orto list pages, branch-card redesign, real backend) — nothing in the plan builds any of these.
- **Breaking-change containment:** the `ServiceOrder` type revision's only pre-existing consumer (`createResourceHooks.test.tsx`) is fixed within Task 1 itself (verified by grep — no other file references the old `orthodontistId`/`reportUrl` fields), so the tree never goes red between commits.
- **Toast-on-view bug avoided:** caught during planning that routing the "clear adminChanged on view" behavior through the generic `serviceOrderHooks.useUpdate()` would incorrectly show a success toast every time a Centro/Orto user opens an OS — Task 2 instead adds a dedicated silent `useMarkServiceOrderViewed` hook.
- **Type consistency:** `ServiceOrder`/`CreateServiceOrderInput`/`ServiceOrderFiles`/`Dentition`/`PlanningOpinion` (Task 1) are consumed identically by Task 2's hooks, Task 3's table, Task 4's create payload, and Task 5's detail rendering — field names (`orthodontistName`, `orthodontistEmail`, `files.upperArchScan`/`lowerArchScan`/`cephalometric`, `diagnosticReportUrl`/`treatmentPlanReportUrl`, `adminChanged`) match verbatim across all five tasks. `serviceOrderHooks`'s shape (Task 2) matches `createResourceHooks`'s existing return type exactly, consumed identically to `branchHooks` in Tasks 3-5.
