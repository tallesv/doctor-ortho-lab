# Centro Service Order Creation (real backend) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire the existing Centro "New Service Order" page to the real backend's `POST /branches/:branchId/service_orders` endpoint, replacing its current mocked creation call — with no new form fields.

**Architecture:** One new bespoke `useMutation`-based hook (the shape needs a root-level sibling field the shared `createResourceHooks` factory can't express) plus a rewire of the existing page's submit handler and Zod schema to the real field/enum values.

**Tech Stack:** React 19, TypeScript, TanStack Query, React Hook Form + Zod, MSW (`msw/node` in tests), Vitest + React Testing Library.

## Global Constraints

- Real backend base URL: `http://localhost:3001`, no `/api` prefix (pre-existing, unaffected by this change).
- Request shape when Centro creates: `{ "email": "<orthodontist email>", "service_order": { "order_number", "patient_name", "dentition", "opinion", "upper_arch", "lower_arch", "profile_teleradiography" } }` — no `age`, no `orthodontist_firebase_id` (that root field and `age` belong to the Orthodontist's own creation path, sub-project 4b, out of scope here).
- `service_order.patient_name` is populated with the value of the existing "Nome do Ortodontista" form field — not a real patient name. This app never collects or displays a real patient name anywhere (LGPD). This is deliberate, confirmed behavior, not a placeholder to fix later.
- `service_order.dentition` is always `'permanent'` — the only option enabled on the form today.
- `service_order.opinion` values are the real English enum (`orthodontic | ortho_surgical | orthopedic`), not the mock's Portuguese one.
- No new form fields, no changes to the credits check/UI (already client-only/decorative, unaffected).
- No changes to Admin, `src/shared/api/ServiceOrders/index.ts`, `src/mocks/**`, or any of sub-project 4a's viewing code (`src/shared/api/RealServiceOrders/index.ts`'s existing `realServiceOrdersByBranchHooks`/`realServiceOrdersByUserHooks`, `src/pages/ServiceOrders/RealDetail/`).
- UI copy is Portuguese, matching existing tone/classes exactly.
- Test files mock Firebase via `vi.mock('@/config/firebase', () => ({ auth: { currentUser: null }, storage: {} }))`, mock `sonner`'s `toast`, mock `firebase/storage`'s `ref`/`uploadBytes`/`getDownloadURL`, and use `setupServer`/`msw`'s `http`/`HttpResponse` — matching the existing pattern already in `src/pages/Centro/ServiceOrders/Nova/index.test.tsx`.

---

### Task 1: Real creation hook + Nova page rewire

**Files:**
- Modify: `src/@types/RealServiceOrder.ts`
- Modify: `src/@types/index.ts`
- Modify: `src/shared/api/RealServiceOrders/index.ts`
- Modify: `src/pages/Centro/ServiceOrders/Nova/index.tsx`
- Modify: `src/pages/Centro/ServiceOrders/Nova/index.test.tsx`

**Interfaces:**
- Produces: `CreateServiceOrderByEmailInput` (exported from `@/@types`), `useCreateServiceOrderByEmail()` (exported from `@/shared/api/RealServiceOrders`) — a TanStack Query mutation hook: `mutate(input: CreateServiceOrderByEmailInput, { onSuccess })`, resolving to a `RealServiceOrder` on success.
- Consumes (existing, unmodified): `realServiceOrdersByBranchHooks.keys.all` from `@/shared/api/RealServiceOrders` (for cache invalidation), `keysToSnakeCase`/`keysToCamelCase` from `@/shared/api/caseTransform`, `api` from `@/client/api`, `useFileUpload` from `@/hooks/useFileUpload`, `branchHooks` from `@/shared/api/Branches` (unchanged — still used for the branch selector/credits display).

- [ ] **Step 1: Add `CreateServiceOrderByEmailInput` to the type file**

Add to `src/@types/RealServiceOrder.ts` (append at the end of the file, after the existing `RealServiceOrder` interface):

```ts
export interface CreateServiceOrderByEmailInput {
  branchId: string
  orthodontistEmail: string
  orderNumber: string
  // Sent as `service_order.patient_name` on the wire. This app never
  // collects or displays a real patient name (LGPD) — Centro's creation
  // flow sends the orthodontist's own name here instead, satisfying the
  // backend's non-null field without ever handling real patient data.
  patientName: string
  dentition: RealDentition
  opinion: RealPlanningOpinion
  upperArch: string
  lowerArch: string
  profileTeleradiography: string
}
```

- [ ] **Step 2: Export it from the `@types` barrel**

In `src/@types/index.ts`, change:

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

to:

```ts
export type {
  RealServiceOrder,
  RealServiceOrderStatus,
  RealDentition,
  RealPlanningOpinion,
  RealServiceOrderBranch,
  RealServiceOrderOrthodontist,
  CreateServiceOrderByEmailInput,
} from './RealServiceOrder'
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc -b`
Expected: no errors (the new type has no consumers yet, but must compile cleanly).

- [ ] **Step 4: Add the bespoke creation hook**

In `src/shared/api/RealServiceOrders/index.ts`, add these imports at the top (alongside the existing ones) and the new hook at the end of the file:

```ts
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api } from '@/client/api'
import { keysToCamelCase, keysToSnakeCase } from '@/shared/api/caseTransform'
import { createResourceHooks } from '@/shared/api/createResourceHooks'
import type { RealServiceOrder, CreateServiceOrderByEmailInput } from '@/@types'
```

(The file already imports `createResourceHooks` and `RealServiceOrder` — don't duplicate those two; add only the new ones: `useMutation`, `useQueryClient`, `toast`, `api`, `keysToCamelCase`, `keysToSnakeCase`, `CreateServiceOrderByEmailInput`.)

Append at the end of the file, after the existing `realServiceOrdersByUserHooks` export:

```ts
// Centro's creation flow identifies the orthodontist by email at the root
// of the body, alongside the wrapped `service_order` object — a shape
// createResourceHooks' generic useCreate can't express (it only wraps the
// whole body under one key). Bespoke useMutation instead, same pattern as
// useFileUpload/useSendReportMutation elsewhere in this codebase.
export function useCreateServiceOrderByEmail() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      branchId,
      orthodontistEmail,
      ...rest
    }: CreateServiceOrderByEmailInput) => {
      const body = {
        email: orthodontistEmail,
        service_order: keysToSnakeCase(rest),
      }
      const data = await api<unknown>(`/branches/${branchId}/service_orders`, {
        method: 'POST',
        body: JSON.stringify(body),
      })
      return keysToCamelCase<RealServiceOrder>(data)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: realServiceOrdersByBranchHooks.keys.all })
      toast.success('Cadastro de ordem de serviço realizado com sucesso.')
    },
    onError: () => {
      toast.error('Não foi possível cadastrar ordem de serviço.')
    },
  })
}
```

- [ ] **Step 5: Typecheck**

Run: `npx tsc -b`
Expected: no errors.

- [ ] **Step 6: Rewrite the Nova page test file**

Replace the full contents of `src/pages/Centro/ServiceOrders/Nova/index.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Routes, Route } from 'react-router'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage'
import NewServiceOrderPage from './index'
import { useAuth } from '@/hooks/auth'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null }, storage: {} }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/hooks/auth')
vi.mock('firebase/storage', () => ({
  ref: vi.fn(),
  uploadBytes: vi.fn(),
  getDownloadURL: vi.fn(),
}))

const mockedUseAuth = vi.mocked(useAuth)
const mockedRef = vi.mocked(ref)
const mockedUploadBytes = vi.mocked(uploadBytes)
const mockedGetDownloadURL = vi.mocked(getDownloadURL)

const LOCAL_BRANCH = {
  id: 'branch-1',
  documentation_center_id: 'center-1',
  name: 'Unidade Matriz',
}

function rawServiceOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: 99,
    branch_id: LOCAL_BRANCH.id,
    orthodontist_id: 1,
    order_number: 'OS-09999',
    status: 'sent',
    request_date: '2026-08-18',
    response_date: null,
    patient_name: 'Dra. Ana Souza',
    age: null,
    dentition: 'permanent',
    opinion: 'orthodontic',
    upper_arch: null,
    lower_arch: null,
    profile_teleradiography: null,
    created_at: '2026-08-18T10:00:00.000Z',
    updated_at: '2026-08-18T10:00:00.000Z',
    branch: { id: LOCAL_BRANCH.id, documentation_center_id: 'center-1', name: LOCAL_BRANCH.name },
    orthodontist: {
      id: 1,
      name: 'Dra. Ana Souza',
      email: 'ana.souza@clinica.com.br',
      phone_number: '',
      specialty: '',
      firebase_id: 'firebase_ortho_1',
    },
    ...overrides,
  }
}

const server = setupServer(
  http.get('*/users/:firebaseId/branches', () => HttpResponse.json([LOCAL_BRANCH])),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
beforeEach(() => {
  mockedRef.mockReset()
  mockedUploadBytes.mockReset()
  mockedGetDownloadURL.mockReset()
  mockedRef.mockImplementation((_storage, path) => ({ fullPath: path }) as never)
  mockedUploadBytes.mockResolvedValue({} as never)
  // Carries the real path through to the resolved URL (instead of one
  // constant for every file) so tests can assert each file landed under
  // the correct field with the correct storage-path convention, not just
  // that *a* URL came back.
  mockedGetDownloadURL.mockImplementation(async (fileRef) =>
    `https://storage.test/${(fileRef as { fullPath: string }).fullPath}`,
  )
})
afterEach(() => {
  server.resetHandlers()
})
afterAll(() => server.close())

function renderPage(branchId: string) {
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
    renderPage(LOCAL_BRANCH.id)

    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('Informe o nome do ortodontista.')).toBeInTheDocument()
  })

  it('does not claim the branch has no credits while the branch list is still loading', async () => {
    let resolveBranches: () => void = () => {}
    // Signals once the handler is actually in flight and has captured the
    // real `resolveBranches` above — without it, calling `resolveBranches()`
    // right after `renderPage` races the async handler and can resolve a
    // stale no-op, leaving the query (and the test) hanging forever.
    const handlerReady = new Promise<void>((markReady) => {
      server.use(
        http.get('*/users/:firebaseId/branches', async () => {
          markReady()
          await new Promise<void>((resolve) => {
            resolveBranches = resolve
          })
          return HttpResponse.json([LOCAL_BRANCH])
        }),
      )
    })
    renderPage(LOCAL_BRANCH.id)

    expect(screen.queryByText('Sem créditos disponíveis nesta filial.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()

    await handlerReady
    resolveBranches()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enviar' })).toBeEnabled())
    expect(screen.queryByText('Sem créditos disponíveis nesta filial.')).not.toBeInTheDocument()
  })

  it('shows a distinct error message and disables submit when the branch fails to load', async () => {
    server.use(http.get('*/users/:firebaseId/branches', () => new HttpResponse(null, { status: 500 })))
    renderPage(LOCAL_BRANCH.id)

    expect(
      await screen.findByText('Não foi possível carregar os dados da filial.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Sem créditos disponíveis nesta filial.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()
  })

  it('creates the service order with the real request shape and returns to the list', async () => {
    const user = userEvent.setup()
    let capturedBody: { email?: string; service_order?: Record<string, unknown> } | null = null
    server.use(
      http.post('*/branches/:branchId/service_orders', async ({ request }) => {
        capturedBody = (await request.json()) as typeof capturedBody
        return HttpResponse.json(rawServiceOrder())
      }),
    )
    renderPage(LOCAL_BRANCH.id)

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

    expect(capturedBody).not.toBeNull()
    expect(capturedBody!.email).toBe('ana.souza@clinica.com.br')
    expect(capturedBody!.service_order).toMatchObject({
      order_number: 'OS-09999',
      patient_name: 'Dra. Ana Souza',
      dentition: 'permanent',
      opinion: 'ortho_surgical',
    })
    expect(capturedBody!.service_order).not.toHaveProperty('age')
    // Each field must be asserted against ITS OWN expected filename and the
    // shared branchId, so a field-swap or a missing branchId segment in the
    // storage path would make this test fail.
    expect(capturedBody!.service_order!.upper_arch).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/[0-9a-f-]{36}-superior\.stl$/,
    )
    expect(capturedBody!.service_order!.lower_arch).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/[0-9a-f-]{36}-inferior\.stl$/,
    )
    expect(capturedBody!.service_order!.profile_teleradiography).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/[0-9a-f-]{36}-perfil\.jpg$/,
    )
  })

  it('shows an error message and does not create the service order when a file upload fails', async () => {
    const user = userEvent.setup()
    mockedUploadBytes.mockRejectedValueOnce(new Error('network error'))
    let postCalled = false
    server.use(
      http.post('*/branches/:branchId/service_orders', () => {
        postCalled = true
        return HttpResponse.json(rawServiceOrder())
      }),
    )
    renderPage(LOCAL_BRANCH.id)

    await user.type(screen.getByLabelText('Nome do Ortodontista'), 'Dra. Ana Souza')
    await user.type(screen.getByLabelText('Email do Ortodontista'), 'ana.souza@clinica.com.br')
    await user.type(screen.getByLabelText('Ordem de Serviço / Número / Registro'), 'OS-08888')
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

    expect(
      await screen.findByText('Não foi possível enviar os arquivos. Tente novamente.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('lista de ordens')).not.toBeInTheDocument()
    expect(postCalled).toBe(false)
  })
})
```

Run: `npx vitest run src/pages/Centro/ServiceOrders/Nova/index.test.tsx`
Expected: FAIL — the page still posts to the mocked `serviceOrderHooks` domain; the new MSW handler for `POST /branches/:branchId/service_orders` never gets hit, so `capturedBody` stays `null` and the "creates..." test fails on `expect(capturedBody).not.toBeNull()`.

- [ ] **Step 7: Rewire the Nova page**

In `src/pages/Centro/ServiceOrders/Nova/index.tsx`:

Change the import block from:

```tsx
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useAuth } from '@/hooks/auth'
import { branchHooks } from '@/shared/api/Branches'
import { serviceOrderHooks } from '@/shared/api/ServiceOrders'
import { useFileUpload } from '@/hooks/useFileUpload'
import Button from '@/components/Button'
import Input from '@/components/Form/Input'
```

to:

```tsx
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useAuth } from '@/hooks/auth'
import { branchHooks } from '@/shared/api/Branches'
import { useCreateServiceOrderByEmail } from '@/shared/api/RealServiceOrders'
import { useFileUpload } from '@/hooks/useFileUpload'
import Button from '@/components/Button'
import Input from '@/components/Form/Input'
```

Change the Zod schema's `planningOpinion` line from:

```ts
  planningOpinion: z.enum(['ortodontico', 'orto_cirurgico', 'ortopedico']),
```

to:

```ts
  planningOpinion: z.enum(['orthodontic', 'ortho_surgical', 'orthopedic']),
```

Change the `useForm` default value from:

```tsx
    resolver: zodResolver(newServiceOrderSchema),
    defaultValues: { planningOpinion: 'ortodontico' },
```

to:

```tsx
    resolver: zodResolver(newServiceOrderSchema),
    defaultValues: { planningOpinion: 'orthodontic' },
```

Change the mutation hook line from:

```tsx
  const { mutate, isPending: isCreating } = serviceOrderHooks.useCreate()
```

to:

```tsx
  const { mutate, isPending: isCreating } = useCreateServiceOrderByEmail()
```

Change the `mutate(...)` call inside `onSubmit` from:

```tsx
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
        files: { upperArchScan, lowerArchScan, cephalometric },
      },
      { onSuccess: () => navigate(`/centro/ordens-de-servico?branchId=${branchId}`) },
    )
```

to:

```tsx
    mutate(
      {
        branchId,
        orthodontistEmail: values.orthodontistEmail,
        orderNumber: values.number,
        // This app never collects or displays a real patient name (LGPD) —
        // the orthodontist's own name satisfies the backend's required
        // field without ever handling real patient data.
        patientName: values.orthodontistName,
        dentition: 'permanent',
        opinion: values.planningOpinion,
        upperArch: upperArchScan,
        lowerArch: lowerArchScan,
        profileTeleradiography: cephalometric,
      },
      { onSuccess: () => navigate(`/centro/ordens-de-servico?branchId=${branchId}`) },
    )
```

Change the three planning-opinion radio `value=` attributes from:

```tsx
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
```

to:

```tsx
            <label className="flex items-center gap-2">
              <input type="radio" value="orthodontic" {...register('planningOpinion')} />
              Ortodôntico
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" value="ortho_surgical" {...register('planningOpinion')} />
              Orto-cirúrgico
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" value="orthopedic" {...register('planningOpinion')} />
              Ortopédico
            </label>
```

Leave the dentition `fieldset` (the "Permanente"/"Mista"/"Decídua" radios) completely untouched — those inputs are deliberately not registered with React Hook Form (per the existing code comment directly above them) and their `value=` attributes are never read anywhere; `dentition: 'permanent'` is hardcoded directly in the `mutate(...)` call above.

- [ ] **Step 8: Run the test file**

Run: `npx vitest run src/pages/Centro/ServiceOrders/Nova/index.test.tsx`
Expected: PASS (5 tests).

- [ ] **Step 9: Full verification**

Run: `npx tsc -b && npx eslint . && npx vitest run`
Expected: typecheck clean, lint clean, full suite green.

- [ ] **Step 10: Commit**

```bash
git add src/@types/RealServiceOrder.ts src/@types/index.ts src/shared/api/RealServiceOrders/index.ts src/pages/Centro/ServiceOrders/Nova/index.tsx src/pages/Centro/ServiceOrders/Nova/index.test.tsx
git commit -m "feat: wire Centro's New Service Order page to the real backend"
```
