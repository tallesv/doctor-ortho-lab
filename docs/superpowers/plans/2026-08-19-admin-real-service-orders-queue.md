# Admin Real Service Orders Queue Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Switch Admin's "Fila de Solicitações" queue and OS detail page from the mocked `ServiceOrder` domain to the real backend, and delete the mocked domain now that nothing will reference it.

**Architecture:** Add a third, unscoped hook set to the existing `RealServiceOrders` domain (`GET /service_orders`, no path params — every order, every branch, every center). Rewrite `AdminQueuePage` to consume it with a trimmed column set. Swap the `/admin/relatorios/:id` route to the existing `RealServiceOrderDetailPage` component (already role-agnostic, no changes needed to it). Then delete the mocked `ServiceOrder` domain end-to-end — type, hooks, mock data/handlers, old detail page, status-label utils — since grep confirms nothing else references any of it once the first three steps land.

**Tech Stack:** React + TypeScript, TanStack Query (`createResourceHooks` factory), MSW (`msw/node`) for tests, Vitest + Testing Library.

## Global Constraints

- New code must not use `unknown` as a type — type API responses explicitly. (The existing `api<unknown>` calls inside `createResourceHooks.ts` are pre-existing shared infrastructure and are explicitly out of scope for this rule.)
- Follow the snake_case-on-the-wire / camelCase-in-the-app convention already established by `caseTransform.ts` — every new MSW test fixture in this plan uses raw snake_case field names, matching `RealDetail/index.test.tsx`'s existing pattern.
- Delete dead code outright — no backwards-compat re-exports, no "// removed" comments. This matches the precedent set when the mocked `Branches` domain was deleted in commit `2bee888`.
- `npm run lint` has zero-warnings tolerance; `npm run build` runs `tsc` before bundling. Both must pass before any task is considered done.

---

### Task 1: Add the unscoped, admin-facing list hook to the `RealServiceOrders` domain

**Files:**
- Modify: `src/shared/api/RealServiceOrders/index.ts`
- Test: `src/shared/api/RealServiceOrders/index.test.tsx` (new file)

**Interfaces:**
- Consumes: `createResourceHooks` from `@/shared/api/createResourceHooks` (existing); `RealServiceOrder` type from `@/@types` (existing).
- Produces: `realServiceOrdersHooks` — an object with `keys`, `useList(params?, queryOptions?)`, `useGet(id: string)`, `useCreate()`, `useUpdate()`, `useDelete()`, exported from `src/shared/api/RealServiceOrders/index.ts`. `useList()` returns `UseQueryResult<RealServiceOrder[]>` fetched from flat `GET /service_orders`. Consumed by Task 2.

- [ ] **Step 1: Write the failing test**

Create `src/shared/api/RealServiceOrders/index.test.tsx`:

```tsx
import { describe, it, expect, beforeAll, afterEach, afterAll, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import { realServiceOrdersHooks } from './index'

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
}

const server = setupServer(
  http.get('*/service_orders', () => HttpResponse.json([RAW_SERVICE_ORDER])),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

describe('realServiceOrdersHooks', () => {
  it('useList fetches every service order from the flat, unscoped endpoint', async () => {
    const { result } = renderHook(() => realServiceOrdersHooks.useList(), {
      wrapper: createWrapper(),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data).toEqual([
      expect.objectContaining({
        id: '3',
        orderNumber: 'OS-2026-001',
        status: 'sent',
        branch: expect.objectContaining({ id: '3', name: 'Filial Paulista' }),
        orthodontist: expect.objectContaining({ id: '1', name: 'Dr. Exemplo' }),
      }),
    ])
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- src/shared/api/RealServiceOrders/index.test.tsx`
Expected: FAIL — `realServiceOrdersHooks` is not exported from `./index`.

- [ ] **Step 3: Implement the hook**

In `src/shared/api/RealServiceOrders/index.ts`, add this export directly after the `realServiceOrdersByUserHooks` declaration (before the `useCreateBranchServiceOrder` comment block):

```ts
// Admin-only: the real backend also exposes a flat, unscoped list — every
// service order across every branch and center. Unlike the two sets above,
// no `collectionPath` override is passed, so `useList()` falls back to
// createResourceHooks' default flat path (`/service_orders`), matching the
// already-flat path every hook set's `useGet` resolves to. Centro/Orto never
// use this hook set — the Admin queue page is its only consumer.
export const realServiceOrdersHooks = createResourceHooks<RealServiceOrder>('service_orders', {
  entityLabel: 'Ordem de Serviço',
  paramKey: 'service_order',
})
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test -- src/shared/api/RealServiceOrders/index.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/shared/api/RealServiceOrders/index.ts src/shared/api/RealServiceOrders/index.test.tsx
git commit -m "feat: add unscoped admin service orders list hook"
```

---

### Task 2: Rewrite the Admin Queue page against real data

**Files:**
- Modify: `src/pages/Admin/Queue/index.tsx`
- Modify (full rewrite): `src/pages/Admin/Queue/index.test.tsx`

**Interfaces:**
- Consumes: `realServiceOrdersHooks` (Task 1) from `@/shared/api/RealServiceOrders`; `getRealStatusLabel(status: RealServiceOrderStatus): string` (existing) from `@/utils/realServiceOrderStatus`; `RealServiceOrder` fields `id`, `orderNumber`, `status`, `branch.name`, `orthodontist.name`.
- Produces: `AdminQueuePage` default export, unchanged signature (no props) — mounted by Task 3's route.

- [ ] **Step 1: Write the failing test**

Replace the full contents of `src/pages/Admin/Queue/index.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Routes, Route } from 'react-router'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import AdminQueuePage from './index'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))

const RAW_SERVICE_ORDERS = [
  {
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
  },
  {
    id: 7,
    branch_id: 5,
    orthodontist_id: 2,
    order_number: 'OS-2026-007',
    status: 'answered',
    request_date: '2026-08-10',
    response_date: '2026-08-12',
    patient_name: 'João Souza',
    age: 22,
    dentition: 'permanent',
    opinion: 'orthodontic',
    upper_arch: null,
    lower_arch: null,
    profile_teleradiography: null,
    created_at: '2026-08-10T10:00:00.000Z',
    updated_at: '2026-08-12T10:00:00.000Z',
    branch: { id: 5, documentation_center_id: 4, name: 'Filial Vila Mariana' },
    orthodontist: {
      id: 2,
      name: 'Dra. Ana Paula',
      email: 'ana.paula@clinicabr.com',
      phone_number: '(11) 98888-8888',
      specialty: 'Ortodontia',
      firebase_id: 'firebase_789',
    },
  },
]

const server = setupServer(http.get('*/service_orders', () => HttpResponse.json(RAW_SERVICE_ORDERS)))

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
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
  it('shows a loading state before the orders arrive', () => {
    renderPage()
    expect(screen.getByText('Carregando...')).toBeInTheDocument()
  })

  it('lists every order across every branch, unfiltered', async () => {
    renderPage()

    for (const os of RAW_SERVICE_ORDERS) {
      await waitFor(() => expect(screen.getByText(os.order_number)).toBeInTheDocument())
    }
  })

  it('shows Filial and Ortodontista for each order, and no Centro column', async () => {
    renderPage()

    const target = RAW_SERVICE_ORDERS[0]
    await waitFor(() => expect(screen.getByText(target.order_number)).toBeInTheDocument())

    const row = screen.getByText(target.order_number).closest('tr')!
    expect(within(row).getByText(target.branch.name)).toBeInTheDocument()
    expect(within(row).getByText(target.orthodontist.name)).toBeInTheDocument()
    expect(screen.queryByText('Centro')).not.toBeInTheDocument()
  })

  it('shows the real 2-state status label for sent and answered orders', async () => {
    renderPage()

    const sent = RAW_SERVICE_ORDERS[0]
    const answered = RAW_SERVICE_ORDERS[1]
    await waitFor(() => expect(screen.getByText(sent.order_number)).toBeInTheDocument())

    const sentRow = screen.getByText(sent.order_number).closest('tr')!
    expect(within(sentRow).getByText('Enviado')).toBeInTheDocument()

    const answeredRow = screen.getByText(answered.order_number).closest('tr')!
    expect(within(answeredRow).getByText('Respondido')).toBeInTheDocument()
  })

  it('links "Ver" to the Admin OS detail route using the real id', async () => {
    renderPage()

    const target = RAW_SERVICE_ORDERS[0]
    await waitFor(() => expect(screen.getByText(target.order_number)).toBeInTheDocument())

    const row = screen.getByText(target.order_number).closest('tr')!
    expect(within(row).getByRole('link', { name: 'Ver' })).toHaveAttribute(
      'href',
      `/admin/relatorios/${target.id}`,
    )
  })

  it('shows an error message when the request fails', async () => {
    server.use(http.get('*/service_orders', () => new HttpResponse(null, { status: 500 })))
    renderPage()

    expect(
      await screen.findByText('Não foi possível carregar as ordens de serviço.'),
    ).toBeInTheDocument()
  })

  it('shows an empty state when there are no orders', async () => {
    server.use(http.get('*/service_orders', () => HttpResponse.json([])))
    renderPage()

    expect(
      await screen.findByText('Nenhuma ordem de serviço encontrada.'),
    ).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- src/pages/Admin/Queue/index.test.tsx`
Expected: FAIL — the page still reads `serviceOrderHooks`/mocked fields (`documentationCenterName`, `branchName`, `orthodontistName`, `number`), so none of the new assertions find matching text, and `os.branch`/`os.orthodontist` are undefined on the mocked shape.

- [ ] **Step 3: Rewrite the page**

Replace the full contents of `src/pages/Admin/Queue/index.tsx`:

```tsx
import { Link } from 'react-router'
import { realServiceOrdersHooks } from '@/shared/api/RealServiceOrders'
import { getRealStatusLabel } from '@/utils/realServiceOrderStatus'

export default function AdminQueuePage() {
  const { data: serviceOrders, isLoading, isError } = realServiceOrdersHooks.useList()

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
                  Nenhuma ordem de serviço encontrada.
                </td>
              </tr>
            )}
            {serviceOrders?.map((os) => (
              <tr key={os.id} className="border-t border-gray-200 dark:border-gray-700">
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">{os.branch.name}</td>
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">
                  {os.orthodontist.name}
                </td>
                <td className="px-4 py-2 font-mono text-gray-900 dark:text-gray-100">
                  {os.orderNumber}
                </td>
                <td className="px-4 py-2">
                  <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                    {getRealStatusLabel(os.status)}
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

Run: `npm test -- src/pages/Admin/Queue/index.test.tsx`
Expected: PASS (all 7 tests)

- [ ] **Step 5: Commit**

```bash
git add src/pages/Admin/Queue/index.tsx src/pages/Admin/Queue/index.test.tsx
git commit -m "feat: point the admin service orders queue at real data"
```

---

### Task 3: Swap the Admin OS detail route to real data

**Files:**
- Modify: `src/routes/index.tsx`
- Modify: `src/routes/index.test.tsx`

**Interfaces:**
- Consumes: `RealServiceOrderDetailPage` (existing, unchanged) from `@/pages/ServiceOrders/RealDetail`; `AdminQueuePage` (Task 2).
- Produces: `/admin/relatorios/:id` now mounts `RealServiceOrderDetailPage`. `routes/index.test.tsx` no longer imports anything from the mocked `ServiceOrder` domain, clearing the way for Task 4's deletion.

- [ ] **Step 1: Write the failing test**

In `src/routes/index.test.tsx`:

1. Remove this import line:
   ```tsx
   import { serviceOrdersFixture, resetServiceOrdersFixture } from '@/mocks/data/serviceOrders'
   ```

2. Change the `server` setup to add a flat `/service_orders` safety net (the Admin queue page now fetches it on every `/admin` render) and drop the stale comment about Branches, which no longer describes what's below it:

   Replace:
   ```tsx
   // The OS routes below render pages that fetch on mount; the shared mock
   // handlers back them so the route assertions see real page content. Branches
   // now hits the real backend (no longer MSW-backed by `handlers`), so a local
   // handler is added here too — without it, `onUnhandledRequest: 'error'` below
   // would fire on every branches request and this safety net would go unused.
   const server = setupServer(
     http.get('*/users/:firebaseId/branches', () => HttpResponse.json([])),
     http.get('*/users/:firebaseId/service_orders', () => HttpResponse.json([])),
     ...handlers,
   )
   ```
   With:
   ```tsx
   // The OS/branches routes below render pages that fetch on mount; these
   // local handlers back them with empty collections so the route assertions
   // see real page content without needing to fixture full lists. `handlers`
   // (from src/mocks/handlers) is spread in for any domain still on MSW —
   // currently none, so it's an empty array.
   const server = setupServer(
     http.get('*/users/:firebaseId/branches', () => HttpResponse.json([])),
     http.get('*/users/:firebaseId/service_orders', () => HttpResponse.json([])),
     http.get('*/service_orders', () => HttpResponse.json([])),
     ...handlers,
   )
   ```

3. Simplify `afterEach`, which no longer needs to reset the deleted fixture:

   Replace:
   ```tsx
   afterEach(() => {
     server.resetHandlers()
     resetServiceOrdersFixture()
   })
   ```
   With:
   ```tsx
   afterEach(() => server.resetHandlers())
   ```

4. Replace the last test in the file (currently reads the mocked fixture) with a real-shaped one, matching the orthodontist test just above it:

   Replace:
   ```tsx
   it('renders the OS detail page at /admin/relatorios/:id for an admin', async () => {
     mockAuth('admin')
     const target = serviceOrdersFixture[0]
     renderAt(`/admin/relatorios/${target.id}`)

     expect(
       await screen.findByRole('heading', {
         name: `Assistente Automático - ${target.branchName}`,
       }),
     ).toBeInTheDocument()
     expect(screen.getByRole('heading', { name: 'Dados da requisição' })).toBeInTheDocument()
   })
   ```
   With:
   ```tsx
   it('renders the OS detail page at /admin/relatorios/:id for an admin', async () => {
     mockAuth('admin')
     server.use(
       http.get('*/service_orders/:id', () =>
         HttpResponse.json({
           id: 9,
           branch_id: 5,
           orthodontist_id: 2,
           order_number: 'OS-2026-009',
           status: 'answered',
           request_date: '2026-08-11',
           response_date: '2026-08-13',
           patient_name: 'Paciente Nove',
           age: 30,
           dentition: 'permanent',
           opinion: 'orthopedic',
           upper_arch: null,
           lower_arch: null,
           profile_teleradiography: null,
           created_at: '2026-08-11T10:00:00.000Z',
           updated_at: '2026-08-13T10:00:00.000Z',
           branch: { id: 5, documentation_center_id: 4, name: 'Filial Vila Mariana' },
           orthodontist: {
             id: 2,
             name: 'Dra. Ana Paula',
             email: 'ana.paula@clinicabr.com',
             phone_number: '(11) 98888-8888',
             specialty: 'Ortodontia',
             firebase_id: 'firebase_789',
           },
         }),
       ),
     )
     renderAt('/admin/relatorios/9')

     expect(
       await screen.findByRole('heading', {
         name: 'Assistente Automático - Filial Vila Mariana',
       }),
     ).toBeInTheDocument()
     expect(screen.getByRole('heading', { name: 'Dados da requisição' })).toBeInTheDocument()
   })
   ```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- src/routes/index.test.tsx`
Expected: FAIL — `/admin/relatorios/:id` still mounts the mocked `ServiceOrderDetailPage`, which doesn't recognize the real snake_case fixture and won't render `Assistente Automático - Filial Vila Mariana` or `Dados da requisição`.

- [ ] **Step 3: Swap the route**

In `src/routes/index.tsx`:

1. Remove this import line:
   ```tsx
   import ServiceOrderDetailPage from '@/pages/ServiceOrders/Detail'
   ```

2. Replace:
   ```tsx
   <Route path="/admin/relatorios/:id" element={<ServiceOrderDetailPage />} />
   ```
   With:
   ```tsx
   <Route path="/admin/relatorios/:id" element={<RealServiceOrderDetailPage />} />
   ```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test -- src/routes/index.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/routes/index.tsx src/routes/index.test.tsx
git commit -m "feat: mount the real OS detail page at the admin route"
```

---

### Task 4: Delete the mocked ServiceOrder domain

**Files:**
- Delete: `src/shared/api/ServiceOrders/index.ts`, `src/shared/api/ServiceOrders/index.test.tsx`
- Delete: `src/pages/ServiceOrders/Detail/index.tsx`, `src/pages/ServiceOrders/Detail/index.test.tsx`
- Delete: `src/mocks/data/serviceOrders.ts`, `src/mocks/handlers/serviceOrders.ts`
- Delete: `src/utils/serviceOrderStatus.ts`, `src/utils/serviceOrderStatus.test.ts`
- Delete: `src/@types/ServiceOrder.ts`
- Modify: `src/@types/index.ts`
- Modify: `src/mocks/handlers/index.ts`
- Modify: `src/shared/api/createResourceHooks.test.tsx`

**Interfaces:**
- Consumes: nothing new — by the end of Task 3, grep confirms no application or test code outside the files listed above references the mocked domain.
- Produces: no public interface changes. `realServiceOrdersHooks` (Task 1), `AdminQueuePage` (Task 2), and the `/admin/relatorios/:id` route (Task 3) are unaffected by this cleanup.

- [ ] **Step 1: Confirm nothing else references the files being deleted**

Run:
```bash
grep -rln "shared/api/ServiceOrders'" src --include="*.tsx" --include="*.ts"
grep -rln "ServiceOrders/Detail" src --include="*.tsx" --include="*.ts"
grep -rln "mocks/data/serviceOrders\|mocks/handlers/serviceOrders" src --include="*.tsx" --include="*.ts"
grep -rln "utils/serviceOrderStatus" src --include="*.tsx" --include="*.ts"
```
Expected: only the files listed in "Files: Delete" above appear in each result (plus, for the last one, `serviceOrderStatus.ts` importing its own type). If anything else appears, stop and re-scope this task before deleting.

- [ ] **Step 2: Decouple `createResourceHooks.test.tsx` from the `ServiceOrder` type**

That test file borrows `ServiceOrder` purely as a realistic multi-field, enum-status example shape to prove the generic factory handles more than trivial resources — it isn't testing the Service Orders domain. Give it a self-contained local type instead.

Replace this import line:
```tsx
import type { ServiceOrder } from '@/@types'
```
With nothing (delete the line — no replacement import needed).

Replace these two handlers inside the `server = setupServer(...)` block:
```tsx
  http.get('*/service-orders', () =>
    HttpResponse.json<ServiceOrder[]>([
      {
        id: 'os-1',
        number: 'OS-0001',
        branchId: 'branch-1',
        branchName: 'Unidade Matriz',
        documentationCenterName: 'OrtoDoc Imagem',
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
  http.post('*/service-orders', async ({ request }) => {
    const input = (await request.json()) as object
    return HttpResponse.json(
      { id: 'os-2', createdAt: '2026-01-02T00:00:00.000Z', ...input },
      { status: 201 },
    )
  }),
```
With:
```tsx
  http.get('*/tickets', () =>
    HttpResponse.json<Ticket[]>([
      {
        id: 'ticket-1',
        title: 'Broken login button',
        assignee: 'Dra. Beatriz Nogueira',
        status: 'open',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ]),
  ),
  http.post('*/tickets', async ({ request }) => {
    const input = (await request.json()) as object
    return HttpResponse.json(
      { id: 'ticket-2', createdAt: '2026-01-02T00:00:00.000Z', ...input },
      { status: 201 },
    )
  }),
```

Add this local type declaration right after the existing `Widget` interface/`widgetsFixture` declarations (before the `server = setupServer(...)` block that now references it):
```tsx
interface Ticket {
  id: string
  title: string
  assignee: string
  status: 'open' | 'closed'
  createdAt: string
}
```

Replace the whole `describe('createResourceHooks — generalizes to a Service Orders-shaped resource', ...)` block:
```tsx
describe('createResourceHooks — generalizes to a Service Orders-shaped resource', () => {
  type CreateServiceOrderInput = Omit<ServiceOrder, 'id' | 'createdAt'>

  const serviceOrderHooks = createResourceHooks<ServiceOrder, CreateServiceOrderInput>(
    'service-orders',
    { entityLabel: 'Ordem de Serviço' },
  )

  it('useList resolves the real ServiceOrder type, including its status field', async () => {
    const { result } = renderHook(() => serviceOrderHooks.useList(), { wrapper: createWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data?.[0].status).toBe('aguardando_analise')
  })

  it('useCreate accepts a ServiceOrder-shaped input and posts it', async () => {
    const { result } = renderHook(() => serviceOrderHooks.useCreate(), { wrapper: createWrapper() })

    result.current.mutate({
      number: 'OS-0002',
      branchId: 'branch-1',
      branchName: 'Unidade Matriz',
      documentationCenterName: 'OrtoDoc Imagem',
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

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.number).toBe('OS-0002')
  })
})
```
With:
```tsx
describe('createResourceHooks — generalizes to a multi-field resource with an enum status', () => {
  type CreateTicketInput = Omit<Ticket, 'id' | 'createdAt'>

  const ticketHooks = createResourceHooks<Ticket, CreateTicketInput>('tickets', {
    entityLabel: 'Ticket',
  })

  it('useList resolves the resource type, including its status field', async () => {
    const { result } = renderHook(() => ticketHooks.useList(), { wrapper: createWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data?.[0].status).toBe('open')
  })

  it('useCreate accepts a resource-shaped input and posts it', async () => {
    const { result } = renderHook(() => ticketHooks.useCreate(), { wrapper: createWrapper() })

    result.current.mutate({
      title: 'Broken signup form',
      assignee: 'Dr. Rafael Tomizawa',
      status: 'open',
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.title).toBe('Broken signup form')
  })
})
```

- [ ] **Step 3: Run the updated test to verify it still passes**

Run: `npm test -- src/shared/api/createResourceHooks.test.tsx`
Expected: PASS (no reference to `ServiceOrder` remains in the file)

- [ ] **Step 4: Update `src/@types/index.ts`**

Remove this export block:
```tsx
export type {
  ServiceOrder,
  ServiceOrderStatus,
  Dentition,
  PlanningOpinion,
  ServiceOrderFiles,
  CreateServiceOrderInput,
} from './ServiceOrder'
```

- [ ] **Step 5: Update `src/mocks/handlers/index.ts`**

Replace its full contents:
```ts
import { serviceOrdersHandlers } from './serviceOrders'

export const handlers = [...serviceOrdersHandlers]
```
With:
```ts
export const handlers = []
```

- [ ] **Step 6: Delete the dead files**

```bash
git rm src/shared/api/ServiceOrders/index.ts src/shared/api/ServiceOrders/index.test.tsx
git rm src/pages/ServiceOrders/Detail/index.tsx src/pages/ServiceOrders/Detail/index.test.tsx
git rm src/mocks/data/serviceOrders.ts src/mocks/handlers/serviceOrders.ts
git rm src/utils/serviceOrderStatus.ts src/utils/serviceOrderStatus.test.ts
git rm src/@types/ServiceOrder.ts
```

- [ ] **Step 7: Run the full verification suite**

Run, in order:
```bash
npm run build
npm run lint
npm test
```
Expected: all three succeed — `tsc` reports no dangling references to deleted modules, ESLint reports zero warnings, and the full test suite passes.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "chore: delete the mocked ServiceOrder domain now that Admin reads real data"
```

---

## Self-Review Notes

- **Spec coverage:** Section A → Task 1. Section B → Task 2. Section C → Task 3. Section D → Task 4 Steps 1, 6–8. Section E → Task 3 (routes test) and Task 4 Step 2 (createResourceHooks test). Section F → Task 2. Non-goals are respected — no changes to `RealServiceOrder`, Centro/Orto pages, credits, or new detail-page behavior anywhere in this plan.
- **Placeholder scan:** No TBDs; every step shows literal code, not a description of code.
- **Type consistency:** `realServiceOrdersHooks` (Task 1) is the exact name consumed in Task 2's `AdminQueuePage` and Task 1's own test. `RealServiceOrderDetailPage` (existing, Task 3) matches the import already used identically at `/centro/ordens-de-servico/:id` and `/orto/:id` in `src/routes/index.tsx`. Task 4's `Ticket`/`ticketHooks` names are self-contained to their one test file and don't leak into any other task.
