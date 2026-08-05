# Admin & Orthodontist Service Order List Pages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the blank `Placeholder` pages at `/admin` (Fila de Solicitações) and `/orto` (Meus Relatórios) with real Service Order list pages, so the existing Service Order flow (list, create, role-gated detail) is reachable end-to-end for all three roles instead of only Centro.

**Architecture:** Both pages reuse the existing `serviceOrderHooks.useList()` (from `createResourceHooks`) and the existing `getAdminStatusLabel`/`getCenterStatusLabel` utilities — no new data-fetching abstractions. Admin's list is unfiltered (its GET handler already returns everything when no `branchId` is present). Orto's list needs one small addition to the mock `GET /service-orders` handler: an optional `?orthodontistEmail=` filter, mirroring the existing `?branchId=` one. Both pages also need a `documentationCenterName` column, which doesn't exist on `ServiceOrder`/`Branch` yet — Task 1 adds it, following the exact denormalization precedent already established for `branchName` (copied onto `ServiceOrder` at creation time so the shared, role-visited OS Detail page and these new list pages never need a client-side join against a role-scoped `/branches` endpoint).

**Tech Stack:** React + TypeScript, TanStack Query, MSW (mock backend), React Router v7, Vitest + React Testing Library, Tailwind CSS v4.

## Global Constraints

- All UI text is Brazilian Portuguese (pt-BR).
- No routing or `src/layout/paths.ts` changes — `/admin` and `/orto` routes and their nav links already exist and are already role-gated via `ProtectedRoute`.
- No search or status filtering on either list — explicitly deferred.
- Server-driven filtering only: any new list filter (Orto's `orthodontistEmail`) must be a query param the mock handler applies, never a client-side `.filter()` over a fully-fetched list.
- Admin's OS Detail route is `/admin/relatorios/:id`; Orto's is `/orto/:id` (both already mounted in `src/routes/index.tsx`, both render the existing shared `ServiceOrderDetailPage`).
- Status label rule: Admin always sees the real 3-state label via `getAdminStatusLabel` (`aguardando_analise`/`em_analise`/`concluida` → "Aguardando análise"/"Em análise"/"Concluída"); Orto always sees the Center-facing 2-state simplification via `getCenterStatusLabel` ("Enviado"/"Respondido").
- `documentationCenterName` value for all seeded mock data (both branches, all three service orders, and the branch-creation POST handler's default): the literal string `'OrtoDoc Imagem'` — both existing branches belong to the same hardcoded center today.
- Every task must leave `npm run build` (tsc) and `npm test` green before its commit.

---

### Task 1: Add `documentationCenterName` to the domain model

**Files:**
- Modify: `src/@types/Branch.ts`
- Modify: `src/@types/ServiceOrder.ts`
- Modify: `src/mocks/data/branches.ts`
- Modify: `src/mocks/data/serviceOrders.ts`
- Modify: `src/mocks/handlers/branches.ts`
- Modify: `src/pages/Centro/ServiceOrders/Nova/index.tsx`
- Modify: `src/pages/Centro/ServiceOrders/Nova/index.test.tsx`
- Modify: `src/shared/api/createResourceHooks.test.tsx`

**Interfaces:**
- Produces: `Branch.documentationCenterName: string`; `ServiceOrder.documentationCenterName: string`; `CreateServiceOrderInput.documentationCenterName: string`. Tasks 2 and 3 read `os.documentationCenterName` directly off every `ServiceOrder` returned by `serviceOrderHooks.useList()` — no further changes needed to consume it.

- [ ] **Step 1: Write the failing assertion**

In `src/pages/Centro/ServiceOrders/Nova/index.test.tsx`, in the existing `it('creates the service order, deducts a credit, and returns to the list', ...)` test, add one line right after the existing `branchName` assertion:

```ts
    expect(created?.branchName).toBe(branchesFixture[0].name)
    expect(created?.documentationCenterName).toBe('OrtoDoc Imagem')
    expect(created?.files.upperArchScan).toBe('superior.stl')
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/pages/Centro/ServiceOrders/Nova/index.test.tsx`
Expected: FAIL — `created?.documentationCenterName` is `undefined`, not `'OrtoDoc Imagem'`.

- [ ] **Step 3: Add `documentationCenterName` to the `Branch` type**

In `src/@types/Branch.ts`, add the field to `Branch` (not `CreateBranchInput` — branch creation via the existing modal form doesn't collect a center name today):

```ts
export interface Branch {
  id: string
  documentationCenterId: string
  documentationCenterName: string
  name: string
  city: string
  state: string
  creditBalance: number
  createdAt: string
}

export interface CreateBranchInput {
  name: string
  city: string
  state: string
}
```

- [ ] **Step 4: Add `documentationCenterName` to the `ServiceOrder` and `CreateServiceOrderInput` types**

In `src/@types/ServiceOrder.ts`, add the field to both interfaces, alongside the existing `branchName`:

```ts
export interface ServiceOrder {
  id: string
  number: string
  branchId: string
  // Denormalized on the record itself: the Detail page is shared by all three
  // roles, and an Orthodontist/Admin cannot fetch the Center's /branches list
  // to resolve this name client-side.
  branchName: string
  documentationCenterName: string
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
  branchName: string
  documentationCenterName: string
  orthodontistName: string
  orthodontistEmail: string
  dentition: Dentition
  planningOpinion: PlanningOpinion
  files: ServiceOrderFiles
}
```

- [ ] **Step 5: Update the seeded branch fixture data**

In `src/mocks/data/branches.ts`, add `documentationCenterName: 'OrtoDoc Imagem'` to both entries in `initialBranches`:

```ts
const initialBranches: Branch[] = [
  {
    id: 'branch-1',
    documentationCenterId: 'center-1',
    documentationCenterName: 'OrtoDoc Imagem',
    name: 'Unidade Matriz',
    city: 'São Paulo',
    state: 'SP',
    creditBalance: 164,
    createdAt: '2026-01-15T10:00:00.000Z',
  },
  {
    id: 'branch-2',
    documentationCenterId: 'center-1',
    documentationCenterName: 'OrtoDoc Imagem',
    name: 'Unidade Sul',
    city: 'Curitiba',
    state: 'PR',
    creditBalance: 87,
    createdAt: '2026-02-20T10:00:00.000Z',
  },
]
```

- [ ] **Step 6: Update the seeded service order fixture data**

In `src/mocks/data/serviceOrders.ts`, add `documentationCenterName: 'OrtoDoc Imagem'` to all three entries in `initialServiceOrders` (placed right after each existing `branchName` line — `os-1` and `os-2` already have `branchName: 'Unidade Matriz'`, `os-3` has `branchName: 'Unidade Sul'`):

```ts
  {
    id: 'os-1',
    number: 'OS-04821',
    branchId: 'branch-1',
    branchName: 'Unidade Matriz',
    documentationCenterName: 'OrtoDoc Imagem',
    orthodontistName: 'Dra. Beatriz Nogueira',
    // ...unchanged fields below...
```

Apply the same one-line addition (`documentationCenterName: 'OrtoDoc Imagem',` right after `branchName`) to the `os-2` and `os-3` entries.

- [ ] **Step 7: Default `documentationCenterName` in the branch-creation POST handler**

In `src/mocks/handlers/branches.ts`, the POST handler builds a `Branch` from `CreateBranchInput`, which does not carry `documentationCenterName` (Step 3 left it off `CreateBranchInput` deliberately). Hardcode the same default the handler already uses for `documentationCenterId`:

```ts
  http.post('*/branches', async ({ request }) => {
    const input = (await request.json()) as CreateBranchInput
    const created: Branch = {
      id: `branch-${crypto.randomUUID()}`,
      documentationCenterId: 'center-1',
      documentationCenterName: 'OrtoDoc Imagem',
      creditBalance: 0,
      createdAt: new Date().toISOString(),
      ...input,
    }
    branchesFixture.push(created)
    return HttpResponse.json(created, { status: 201 })
  }),
```

- [ ] **Step 8: Pass `documentationCenterName` through on Service Order creation**

In `src/pages/Centro/ServiceOrders/Nova/index.tsx`, in `onSubmit`, add the field to the `mutate` payload right after the existing `branchName` line:

```ts
    mutate(
      {
        number: values.number,
        branchId,
        branchName: branch?.name ?? '',
        documentationCenterName: branch?.documentationCenterName ?? '',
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
```

- [ ] **Step 9: Run the test to verify it passes**

Run: `npx vitest run src/pages/Centro/ServiceOrders/Nova/index.test.tsx`
Expected: PASS

- [ ] **Step 10: Fix the two `ServiceOrder`-shaped literals in `createResourceHooks.test.tsx`**

`ServiceOrder` is now missing a required field in this file's two hand-written literals, which will fail `tsc`. In `src/shared/api/createResourceHooks.test.tsx`, add `documentationCenterName: 'OrtoDoc Imagem',` right after `branchName: 'Unidade Matriz',` in both places: the `HttpResponse.json<ServiceOrder[]>([...])` handler literal near the top of the file, and the `result.current.mutate({...})` call inside `it('useCreate accepts a ServiceOrder-shaped input and posts it', ...)`.

- [ ] **Step 11: Run the full test suite and the build**

Run: `npm test`
Expected: PASS, all files.

Run: `npm run build`
Expected: PASS — no type errors.

- [ ] **Step 12: Commit**

```bash
git add src/@types/Branch.ts src/@types/ServiceOrder.ts src/mocks/data/branches.ts src/mocks/data/serviceOrders.ts src/mocks/handlers/branches.ts src/pages/Centro/ServiceOrders/Nova/index.tsx src/pages/Centro/ServiceOrders/Nova/index.test.tsx src/shared/api/createResourceHooks.test.tsx
git commit -m "feat: denormalize documentationCenterName onto Branch and ServiceOrder"
```

---

### Task 2: Admin — Fila de Solicitações page (`/admin`)

**Files:**
- Modify: `src/pages/Admin/Queue/index.tsx`
- Test: `src/pages/Admin/Queue/index.test.tsx`

**Interfaces:**
- Consumes: `serviceOrderHooks` from `@/shared/api/ServiceOrders` (`useList(params?: Record<string, string | undefined>)` → `useQuery` result with `.data: ServiceOrder[] | undefined`, `.isLoading`, `.isError`); `getAdminStatusLabel(status: ServiceOrderStatus): string` from `@/utils/serviceOrderStatus`; `ServiceOrder` fields `id`, `number`, `branchName`, `documentationCenterName`, `orthodontistName`, `status` from `@/@types` (all present as of Task 1); `serviceOrdersHandlers` from `@/mocks/handlers/serviceOrders` and `resetServiceOrdersFixture`/`serviceOrdersFixture` from `@/mocks/data/serviceOrders` for the test.
- Produces: nothing consumed by later tasks — this page is a leaf.

- [ ] **Step 1: Write the failing test**

Create `src/pages/Admin/Queue/index.test.tsx`:

```tsx
import { describe, it, expect, beforeAll, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Routes, Route } from 'react-router'
import { setupServer } from 'msw/node'
import AdminQueuePage from './index'
import { serviceOrdersHandlers } from '@/mocks/handlers/serviceOrders'
import { serviceOrdersFixture, resetServiceOrdersFixture } from '@/mocks/data/serviceOrders'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))

const server = setupServer(...serviceOrdersHandlers)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  resetServiceOrdersFixture()
})
afterAll(() => server.close())

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route path="/admin" element={<AdminQueuePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('AdminQueuePage', () => {
  it('lists service orders across every branch and center, unfiltered', async () => {
    renderPage()

    for (const os of serviceOrdersFixture) {
      await waitFor(() => expect(screen.getByText(os.number)).toBeInTheDocument())
    }
  })

  it('shows the Center and Filial columns for each order', async () => {
    renderPage()

    const target = serviceOrdersFixture[0]
    await waitFor(() => expect(screen.getByText(target.number)).toBeInTheDocument())

    const row = screen.getByText(target.number).closest('tr')!
    expect(within(row).getByText(target.documentationCenterName)).toBeInTheDocument()
    expect(within(row).getByText(target.branchName)).toBeInTheDocument()
  })

  it('shows the real 3-state admin status label, not the Center-facing simplification', async () => {
    renderPage()

    const emAnalise = serviceOrdersFixture.find((os) => os.status === 'em_analise')!
    await waitFor(() => expect(screen.getByText(emAnalise.number)).toBeInTheDocument())

    const row = screen.getByText(emAnalise.number).closest('tr')!
    expect(within(row).getByText('Em análise')).toBeInTheDocument()
    expect(within(row).queryByText('Enviado')).not.toBeInTheDocument()
  })

  it('links "Ver" to the Admin OS detail route', async () => {
    renderPage()

    const target = serviceOrdersFixture[0]
    await waitFor(() => expect(screen.getByText(target.number)).toBeInTheDocument())

    const row = screen.getByText(target.number).closest('tr')!
    expect(within(row).getByRole('link', { name: 'Ver' })).toHaveAttribute(
      'href',
      `/admin/relatorios/${target.id}`,
    )
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/pages/Admin/Queue/index.test.tsx`
Expected: FAIL — `AdminQueuePage` still renders `<Placeholder title="Fila de Solicitações" />`, none of the assertions find their targets.

- [ ] **Step 3: Implement the page**

Replace the contents of `src/pages/Admin/Queue/index.tsx`:

```tsx
import { Link } from 'react-router'
import { serviceOrderHooks } from '@/shared/api/ServiceOrders'
import { getAdminStatusLabel } from '@/utils/serviceOrderStatus'

export default function AdminQueuePage() {
  const { data: serviceOrders, isLoading, isError } = serviceOrderHooks.useList()

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
          Fila de Solicitações
        </h1>
      </div>

      <div className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 dark:bg-gray-800">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Centro
              </th>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Filial
              </th>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Ortodontista
              </th>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Ordem de Serviço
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
                <td colSpan={6} className="px-4 py-6 text-center text-gray-500 dark:text-gray-400">
                  Carregando...
                </td>
              </tr>
            )}
            {!isLoading && isError && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-red-600 dark:text-red-400">
                  Não foi possível carregar as ordens de serviço.
                </td>
              </tr>
            )}
            {!isLoading && !isError && serviceOrders?.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-gray-500 dark:text-gray-400">
                  Nenhuma ordem de serviço encontrada.
                </td>
              </tr>
            )}
            {serviceOrders?.map((os) => (
              <tr key={os.id} className="border-t border-gray-200 dark:border-gray-700">
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">
                  {os.documentationCenterName}
                </td>
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">{os.branchName}</td>
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">
                  {os.orthodontistName}
                </td>
                <td className="px-4 py-2 font-mono text-gray-900 dark:text-gray-100">
                  {os.number}
                </td>
                <td className="px-4 py-2">
                  <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                    {getAdminStatusLabel(os.status)}
                  </span>
                </td>
                <td className="px-4 py-2">
                  <Link
                    to={`/admin/relatorios/${os.id}`}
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

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/pages/Admin/Queue/index.test.tsx`
Expected: PASS, all 4 tests.

- [ ] **Step 5: Commit**

```bash
git add src/pages/Admin/Queue/index.tsx src/pages/Admin/Queue/index.test.tsx
git commit -m "feat: build Admin Fila de Solicitações list page"
```

---

### Task 3: Orthodontist — Meus Relatórios page (`/orto`), with a new `orthodontistEmail` mock filter

**Files:**
- Modify: `src/mocks/handlers/serviceOrders.ts`
- Modify: `src/pages/Orto/Reports/index.tsx`
- Test: `src/pages/Orto/Reports/index.test.tsx`

**Interfaces:**
- Consumes: `serviceOrderHooks.useList(params?: Record<string, string | undefined>)` (same hook as Task 2, called with `{ orthodontistEmail }`); `getCenterStatusLabel(status: ServiceOrderStatus): 'Enviado' | 'Respondido'` from `@/utils/serviceOrderStatus`; `useAuth()` from `@/hooks/auth`, specifically its `user: FirebaseUser | null` field (`user?.email: string | null | undefined`).
- Produces: `GET */service-orders` mock handler now also accepts `?orthodontistEmail=` as an optional filter, applied alongside the existing `?branchId=` (both narrow independently when present, matching the pattern documented in the plan's Global Constraints).

- [ ] **Step 1: Write the failing test**

Create `src/pages/Orto/Reports/index.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Routes, Route } from 'react-router'
import { setupServer } from 'msw/node'
import OrtoReportsPage from './index'
import { useAuth } from '@/hooks/auth'
import { serviceOrdersHandlers } from '@/mocks/handlers/serviceOrders'
import { serviceOrdersFixture, resetServiceOrdersFixture } from '@/mocks/data/serviceOrders'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

const server = setupServer(...serviceOrdersHandlers)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
beforeEach(() => {
  mockedUseAuth.mockReset()
})
afterEach(() => {
  server.resetHandlers()
  resetServiceOrdersFixture()
})
afterAll(() => server.close())

function mockSignedInAs(email: string | null) {
  mockedUseAuth.mockReturnValue({
    user: { email } as never,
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
  it("shows only the signed-in orthodontist's own service orders", async () => {
    const mine = serviceOrdersFixture[0]
    const someoneElses = serviceOrdersFixture.find(
      (os) => os.orthodontistEmail !== mine.orthodontistEmail,
    )!
    mockSignedInAs(mine.orthodontistEmail)
    renderPage()

    await waitFor(() => expect(screen.getByText(mine.number)).toBeInTheDocument())
    expect(screen.queryByText(someoneElses.number)).not.toBeInTheDocument()
  })

  it('shows the Center-facing 2-state status label, not the admin 3-state one', async () => {
    const mine = serviceOrdersFixture.find((os) => os.status === 'concluida')!
    mockSignedInAs(mine.orthodontistEmail)
    renderPage()

    const row = await screen.findByText(mine.number).then((el) => el.closest('tr')!)
    expect(within(row).getByText('Respondido')).toBeInTheDocument()
    expect(within(row).queryByText('Concluída')).not.toBeInTheDocument()
  })

  it('links "Ver" to the Orto OS detail route', async () => {
    const mine = serviceOrdersFixture[0]
    mockSignedInAs(mine.orthodontistEmail)
    renderPage()

    const row = await screen.findByText(mine.number).then((el) => el.closest('tr')!)
    expect(within(row).getByRole('link', { name: 'Ver' })).toHaveAttribute(
      'href',
      `/orto/${mine.id}`,
    )
  })

  it('shows the empty-state message when no service order matches the signed-in email', async () => {
    mockSignedInAs('nobody@example.com')
    renderPage()

    expect(await screen.findByText('Nenhum relatório encontrado.')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/pages/Orto/Reports/index.test.tsx`
Expected: FAIL — `OrtoReportsPage` still renders `<Placeholder title="Meus Relatórios" />`.

- [ ] **Step 3: Add the `orthodontistEmail` filter to the mock handler**

In `src/mocks/handlers/serviceOrders.ts`, update the `GET */service-orders` handler to apply both optional filters:

```ts
  http.get('*/service-orders', ({ request }) => {
    const url = new URL(request.url)
    const branchId = url.searchParams.get('branchId')
    const orthodontistEmail = url.searchParams.get('orthodontistEmail')
    let results = serviceOrdersFixture
    if (branchId) results = results.filter((os) => os.branchId === branchId)
    if (orthodontistEmail) {
      results = results.filter((os) => os.orthodontistEmail === orthodontistEmail)
    }
    return HttpResponse.json(results)
  }),
```

- [ ] **Step 4: Implement the page**

Replace the contents of `src/pages/Orto/Reports/index.tsx`:

```tsx
import { Link } from 'react-router'
import { useAuth } from '@/hooks/auth'
import { serviceOrderHooks } from '@/shared/api/ServiceOrders'
import { getCenterStatusLabel } from '@/utils/serviceOrderStatus'

export default function OrtoReportsPage() {
  const { user } = useAuth()
  const {
    data: serviceOrders,
    isLoading,
    isError,
  } = serviceOrderHooks.useList(user?.email ? { orthodontistEmail: user.email } : undefined)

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
                Centro de Documentação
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
            {!isLoading && !isError && serviceOrders?.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-gray-500 dark:text-gray-400">
                  Nenhum relatório encontrado.
                </td>
              </tr>
            )}
            {serviceOrders?.map((os) => (
              <tr key={os.id} className="border-t border-gray-200 dark:border-gray-700">
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">
                  {os.documentationCenterName}
                </td>
                <td className="px-4 py-2 font-mono text-gray-900 dark:text-gray-100">
                  {os.number}
                </td>
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">
                  {new Date(os.createdAt).toLocaleDateString('pt-BR')}
                </td>
                <td className="px-4 py-2">
                  <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                    {getCenterStatusLabel(os.status)}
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

- [ ] **Step 5: Run the test to verify it passes**

Run: `npx vitest run src/pages/Orto/Reports/index.test.tsx`
Expected: PASS, all 4 tests.

- [ ] **Step 6: Run the full test suite and the build**

Run: `npm test`
Expected: PASS, all files (this also re-verifies Task 2's Admin test and Task 1's Nova test still pass against the now-twice-modified `serviceOrders.ts` handler).

Run: `npm run build`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/mocks/handlers/serviceOrders.ts src/pages/Orto/Reports/index.tsx src/pages/Orto/Reports/index.test.tsx
git commit -m "feat: build Orto Meus Relatórios list page with orthodontistEmail filter"
```
