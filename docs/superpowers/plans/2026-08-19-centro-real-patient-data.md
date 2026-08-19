# Centro Real Patient Data Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Switch Centro's Service Order creation to identify the orthodontist by their real `firebaseId` (from the search-select) instead of email, and collect/display real patient name and age instead of the previous LGPD placeholder.

**Architecture:** Task 1 changes the write side — the create request shape, the bespoke mutation hook (renamed), and two new required fields on Centro's Nova form. Task 2 changes the read side — the OS Detail page now displays the patient data that's been on every API response since sub-project 4a but was never rendered. The two tasks touch disjoint files and have no code dependency on each other.

**Tech Stack:** React 19, TypeScript, TanStack Query, React Hook Form + Zod, MSW (`msw/node` in tests), Vitest + React Testing Library.

## Global Constraints

- New request shape for Centro's creation: `{ "orthodontist_firebase_id": "<selected orthodontist's real firebaseId>", "service_order": { "order_number", "patient_name", "age", "dentition", "opinion", "upper_arch", "lower_arch", "profile_teleradiography" } }`. `email` is dropped entirely, not sent alongside it.
- `patient_name`/`age` are real, collected patient data now — not derived from the selected orthodontist, no longer an LGPD placeholder.
- `age` is required on Centro's form, validated as an integer between 0 and 129 (matches the backend's own documented constraint).
- The 404/422 "orthodontist not found" inline message changes from "Ortodontista não encontrado para este e-mail." to "Ortodontista não encontrado." — no email is part of the request to reference anymore.
- `useCreateServiceOrderByEmail` is renamed `useCreateBranchServiceOrder`; `CreateServiceOrderByEmailInput` is renamed `CreateBranchServiceOrderInput`.
- `RealServiceOrder`'s `patientName`/`age` are now displayed on `RealServiceOrderDetailPage` (Centro's and Orto's shared Detail page) — this reverses the prior "never rendered (LGPD)" rule for that page specifically. No changes to list pages (Centro's/Orto's Service Orders tables stay as they are) or to Admin's separate, untouched mocked flow.
- UI copy is Portuguese, matching existing tone/classes exactly.
- No changes to file upload, dentition, or planning-opinion logic. No changes to sub-project 4b/4c (not started).

---

### Task 1: Real orthodontist id + real patient data on Centro's creation

**Files:**
- Modify: `src/@types/RealServiceOrder.ts`
- Modify: `src/@types/index.ts`
- Modify: `src/shared/api/RealServiceOrders/index.ts`
- Modify: `src/pages/Centro/ServiceOrders/Nova/index.tsx`
- Modify: `src/pages/Centro/ServiceOrders/Nova/index.test.tsx`
- Modify: `CLAUDE.md`

**Interfaces:**
- Produces: `CreateBranchServiceOrderInput` (exported from `@/@types`) — `{ branchId: string; orthodontistFirebaseId: string; orderNumber: string; patientName: string; age: number; dentition: RealDentition; opinion: RealPlanningOpinion; upperArch: string; lowerArch: string; profileTeleradiography: string }`.
- Produces: `useCreateBranchServiceOrder()` (exported from `@/shared/api/RealServiceOrders`) — a TanStack Query mutation hook, same shape as the previous `useCreateServiceOrderByEmail` (`mutate(input, { onSuccess })`, resolves to `RealServiceOrder`).
- Consumes (existing, unmodified): `RealUser` from `@/@types` (has `firebaseId: string`), `ApiError` from `@/client/api`, `useFileUpload`, `branchHooks`, `Input`, `Button`, `SearchSelect`, `useOrthodontistsQuery`.

- [ ] **Step 1: Rename and update the create input type**

In `src/@types/RealServiceOrder.ts`, replace:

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

with:

```ts
export interface CreateBranchServiceOrderInput {
  branchId: string
  orthodontistFirebaseId: string
  orderNumber: string
  patientName: string
  age: number
  dentition: RealDentition
  opinion: RealPlanningOpinion
  upperArch: string
  lowerArch: string
  profileTeleradiography: string
}
```

- [ ] **Step 2: Update the barrel export**

In `src/@types/index.ts`, change:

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

to:

```ts
export type {
  RealServiceOrder,
  RealServiceOrderStatus,
  RealDentition,
  RealPlanningOpinion,
  RealServiceOrderBranch,
  RealServiceOrderOrthodontist,
  CreateBranchServiceOrderInput,
} from './RealServiceOrder'
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc -b`
Expected: errors in `src/shared/api/RealServiceOrders/index.ts` and `src/pages/Centro/ServiceOrders/Nova/index.tsx` (both still reference the old type/hook names) — confirms the rename is wired through, fixed in the next steps.

- [ ] **Step 4: Rename and update the mutation hook**

In `src/shared/api/RealServiceOrders/index.ts`, replace the whole `useCreateServiceOrderByEmail` function and its import:

Change the import line:

```ts
import type { RealServiceOrder, CreateServiceOrderByEmailInput } from '@/@types'
```

to:

```ts
import type { RealServiceOrder, CreateBranchServiceOrderInput } from '@/@types'
```

Replace the function itself:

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
    onError: (error) => {
      // The orthodontist-not-found case gets its own inline message under
      // the orthodontist search-select (see the Nova page) instead of this generic toast —
      // it's the single most likely real-world failure of this flow, and a
      // typo deserves a more actionable message than "something went wrong."
      const isOrthodontistNotFound = error instanceof ApiError && [404, 422].includes(error.status)
      if (!isOrthodontistNotFound) {
        toast.error('Não foi possível cadastrar ordem de serviço.')
      }
    },
  })
}
```

with:

```ts
// Centro's creation flow identifies the orthodontist by their real
// firebaseId at the root of the body, alongside the wrapped `service_order`
// object — a shape createResourceHooks' generic useCreate can't express (it
// only wraps the whole body under one key). Bespoke useMutation instead,
// same pattern as useFileUpload/useSendReportMutation elsewhere in this
// codebase. Named for the branch-scoped endpoint it posts to, since a
// differently-scoped creation hook (e.g. for the Orthodontist's own
// self-creation flow, sub-project 4b) may exist alongside this one later.
export function useCreateBranchServiceOrder() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      branchId,
      orthodontistFirebaseId,
      ...rest
    }: CreateBranchServiceOrderInput) => {
      const body = {
        orthodontist_firebase_id: orthodontistFirebaseId,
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
    onError: (error) => {
      // The orthodontist-not-found case gets its own inline message under
      // the orthodontist search-select (see the Nova page) instead of this
      // generic toast — it's the single most likely real-world failure of
      // this flow, and a stale selection deserves a more actionable message
      // than "something went wrong."
      const isOrthodontistNotFound = error instanceof ApiError && [404, 422].includes(error.status)
      if (!isOrthodontistNotFound) {
        toast.error('Não foi possível cadastrar ordem de serviço.')
      }
    },
  })
}
```

- [ ] **Step 5: Typecheck**

Run: `npx tsc -b`
Expected: errors only in `src/pages/Centro/ServiceOrders/Nova/index.tsx` (still references the old hook/type names) — fixed next.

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

const RAW_USERS = [
  {
    id: 1,
    name: 'Dra. Ana Souza',
    email: 'ana.souza@clinica.com.br',
    firebase_id: 'firebase_ortho_1',
    admin: false,
    user_type: 'dentist',
  },
  {
    id: 2,
    name: 'Centro Exemplo',
    email: 'centro@exemplo.com.br',
    firebase_id: 'firebase_centro_1',
    admin: false,
    user_type: 'documentation_center',
  },
  {
    id: 3,
    name: 'Dr. Bruno Lima',
    email: 'bruno.lima@clinica.com.br',
    firebase_id: 'firebase_ortho_2',
    admin: false,
    user_type: 'dentist',
  },
]

function rawServiceOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: 99,
    branch_id: LOCAL_BRANCH.id,
    orthodontist_id: 1,
    order_number: 'OS-09999',
    status: 'sent',
    request_date: '2026-08-18',
    response_date: null,
    patient_name: 'Maria Silva',
    age: 14,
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
  // GET /users is wrapped in a summary envelope, not a bare array.
  http.get('*/users', () =>
    HttpResponse.json({
      total_users: RAW_USERS.length,
      users_with_credit: RAW_USERS.length,
      users: RAW_USERS,
    }),
  ),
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

async function selectOrthodontist(user: ReturnType<typeof userEvent.setup>) {
  await waitFor(() => expect(screen.getByLabelText('Ortodontista')).not.toBeDisabled())
  await user.click(screen.getByLabelText('Ortodontista'))
  await screen.findByText('Dra. Ana Souza (ana.souza@clinica.com.br)')
  await user.click(screen.getByText('Dra. Ana Souza (ana.souza@clinica.com.br)'))
}

async function fillRequiredFields(user: ReturnType<typeof userEvent.setup>, orderNumber: string) {
  await selectOrthodontist(user)
  await user.type(screen.getByLabelText('Nome do Paciente'), 'Maria Silva')
  await user.type(screen.getByLabelText('Idade do Paciente'), '14')
  await user.type(screen.getByLabelText('Ordem de Serviço / Número / Registro'), orderNumber)
  await user.upload(
    screen.getByLabelText('Envio do escaneamento do arco superior'),
    makeFile('superior.stl'),
  )
  await user.upload(
    screen.getByLabelText('Envio do escaneamento do arco inferior'),
    makeFile('inferior.stl'),
  )
  await user.upload(screen.getByLabelText('Envio telerradiografia de perfil'), makeFile('perfil.jpg'))
}

describe('NewServiceOrderPage', () => {
  it('only lists orthodontists (user_type dentist) in the search-select, not every user', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await waitFor(() => expect(screen.getByLabelText('Ortodontista')).not.toBeDisabled())
    await user.click(screen.getByLabelText('Ortodontista'))

    expect(await screen.findByText('Dra. Ana Souza (ana.souza@clinica.com.br)')).toBeInTheDocument()
    expect(screen.getByText('Dr. Bruno Lima (bruno.lima@clinica.com.br)')).toBeInTheDocument()
    expect(screen.queryByText(/Centro Exemplo/)).not.toBeInTheDocument()
  })

  it('shows a validation error when no orthodontist is selected on submit', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await waitFor(() => expect(screen.getByLabelText('Ortodontista')).not.toBeDisabled())
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('Selecione um ortodontista.')).toBeInTheDocument()
  })

  it('shows a validation error when the patient name is missing', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('Informe o nome do paciente.')).toBeInTheDocument()
  })

  it('shows a validation error when the patient age is out of the valid range', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await user.type(screen.getByLabelText('Idade do Paciente'), '200')
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('A idade deve estar entre 0 e 129.')).toBeInTheDocument()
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

  it('shows an error message and disables submit when the orthodontists list fails to load', async () => {
    server.use(http.get('*/users', () => new HttpResponse(null, { status: 500 })))
    renderPage(LOCAL_BRANCH.id)

    expect(
      await screen.findByText('Não foi possível carregar a lista de ortodontistas.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()
  })

  it('creates the service order with the real request shape and returns to the list', async () => {
    const user = userEvent.setup()
    let capturedBody: {
      orthodontist_firebase_id?: string
      service_order?: Record<string, unknown>
    } | null = null
    server.use(
      http.post('*/branches/:branchId/service_orders', async ({ request }) => {
        capturedBody = (await request.json()) as typeof capturedBody
        return HttpResponse.json(rawServiceOrder())
      }),
    )
    renderPage(LOCAL_BRANCH.id)

    await fillRequiredFields(user, 'OS-09999')
    await user.click(screen.getByRole('radio', { name: 'Orto-cirúrgico' }))

    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('lista de ordens')).toBeInTheDocument()

    expect(capturedBody).not.toBeNull()
    expect(capturedBody!.orthodontist_firebase_id).toBe('firebase_ortho_1')
    expect(capturedBody!.service_order).toMatchObject({
      order_number: 'OS-09999',
      patient_name: 'Maria Silva',
      age: 14,
      dentition: 'permanent',
      opinion: 'ortho_surgical',
    })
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

  it('shows an inline error next to the orthodontist field when the orthodontist is not found', async () => {
    const user = userEvent.setup()
    server.use(
      http.post('*/branches/:branchId/service_orders', () =>
        HttpResponse.json({ error: 'orthodontist not found' }, { status: 404 }),
      ),
    )
    renderPage(LOCAL_BRANCH.id)

    await fillRequiredFields(user, 'OS-07777')

    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('Ortodontista não encontrado.')).toBeInTheDocument()
    expect(screen.queryByText('lista de ordens')).not.toBeInTheDocument()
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

    await fillRequiredFields(user, 'OS-08888')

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
Expected: FAIL — the page still has no "Nome do Paciente"/"Idade do Paciente" fields, still uses the old hook/body shape, still shows the old "para este e-mail" message.

- [ ] **Step 7: Rewire the Nova page**

Replace the full contents of `src/pages/Centro/ServiceOrders/Nova/index.tsx`:

```tsx
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useAuth } from '@/hooks/auth'
import { branchHooks } from '@/shared/api/Branches'
import { useCreateBranchServiceOrder } from '@/shared/api/RealServiceOrders'
import { useOrthodontistsQuery } from '@/shared/api/Users/useOrthodontistsQuery'
import { useFileUpload } from '@/hooks/useFileUpload'
import { ApiError } from '@/client/api'
import Button from '@/components/Button'
import Input from '@/components/Form/Input'
import SearchSelect from '@/components/Form/SearchSelect'
import type { RealUser } from '@/@types'

const newServiceOrderSchema = z.object({
  orthodontist: z.custom<RealUser>(
    (val) => val !== null && val !== undefined,
    'Selecione um ortodontista.',
  ),
  patientName: z.string().min(1, 'Informe o nome do paciente.'),
  age: z
    .number({ invalid_type_error: 'Informe a idade do paciente.' })
    .int('A idade deve ser um número inteiro.')
    .min(0, 'A idade deve estar entre 0 e 129.')
    .max(129, 'A idade deve estar entre 0 e 129.'),
  number: z.string().min(1, 'Informe o número da ordem de serviço.'),
  planningOpinion: z.enum(['orthodontic', 'ortho_surgical', 'orthopedic']),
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
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const branchId = searchParams.get('branchId') ?? ''

  const {
    data: branches,
    isLoading: isLoadingBranches,
    isError: isBranchesError,
  } = branchHooks.useList(user?.uid ? { firebaseId: user.uid } : undefined)
  const branch = branches?.find((b) => b.id === branchId)
  const hasCredits = (branch?.creditBalance ?? 0) > 0

  const {
    data: orthodontists,
    isLoading: isLoadingOrthodontists,
    isError: isOrthodontistsError,
  } = useOrthodontistsQuery()

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<NewServiceOrderFormValues>({
    resolver: zodResolver(newServiceOrderSchema),
    defaultValues: { planningOpinion: 'orthodontic' },
  })
  const upperArchUpload = useFileUpload()
  const lowerArchUpload = useFileUpload()
  const teleRxUpload = useFileUpload()
  const { mutate, isPending: isCreating, error: createError } = useCreateBranchServiceOrder()
  const [uploadError, setUploadError] = useState(false)

  const orthodontistNotFound =
    createError instanceof ApiError && [404, 422].includes(createError.status)

  const isSubmitting =
    isCreating || upperArchUpload.isPending || lowerArchUpload.isPending || teleRxUpload.isPending
  const canSubmit =
    hasCredits && !isBranchesError && !isOrthodontistsError && !isLoadingOrthodontists

  async function onSubmit(values: NewServiceOrderFormValues) {
    setUploadError(false)

    let upperArchScan: string
    let lowerArchScan: string
    let cephalometric: string
    try {
      ;[upperArchScan, lowerArchScan, cephalometric] = await Promise.all([
        upperArchUpload.mutateAsync({
          file: values.upperArchScan[0],
          path: `service-orders/${branchId}/${crypto.randomUUID()}-${values.upperArchScan[0].name}`,
        }),
        lowerArchUpload.mutateAsync({
          file: values.lowerArchScan[0],
          path: `service-orders/${branchId}/${crypto.randomUUID()}-${values.lowerArchScan[0].name}`,
        }),
        teleRxUpload.mutateAsync({
          file: values.cephalometric[0],
          path: `service-orders/${branchId}/${crypto.randomUUID()}-${values.cephalometric[0].name}`,
        }),
      ])
    } catch {
      setUploadError(true)
      return
    }

    mutate(
      {
        branchId,
        orthodontistFirebaseId: values.orthodontist.firebaseId,
        orderNumber: values.number,
        patientName: values.patientName,
        age: values.age,
        dentition: 'permanent',
        opinion: values.planningOpinion,
        upperArch: upperArchScan,
        lowerArch: lowerArchScan,
        profileTeleradiography: cephalometric,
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

        <Controller
          name="orthodontist"
          control={control}
          render={({ field }) => (
            <SearchSelect<RealUser>
              label="Ortodontista"
              options={orthodontists ?? []}
              isLoading={isLoadingOrthodontists}
              getOptionKey={(o) => o.id}
              getOptionLabel={(o) => `${o.name} (${o.email})`}
              getOptionSearchText={(o) => `${o.name} ${o.email}`}
              value={field.value ?? null}
              onChange={field.onChange}
              error={
                errors.orthodontist?.message ??
                (orthodontistNotFound ? 'Ortodontista não encontrado.' : undefined)
              }
            />
          )}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Nome do Paciente"
            {...register('patientName')}
            error={errors.patientName?.message}
          />
          <Input
            label="Idade do Paciente"
            type="number"
            {...register('age', { valueAsNumber: true })}
            error={errors.age?.message}
          />
        </div>

        <Input
          label="Ordem de Serviço / Número / Registro"
          {...register('number')}
          error={errors.number?.message}
        />

        {/* Deliberately NOT registered with React Hook Form / Zod: only "Permanente"
            is selectable today, so `dentition` is hardcoded in onSubmit. When "Mista"
            and "Decídua" ship, register this field with RHF and add it to the Zod
            schema instead of hardcoding the value in the submit payload. */}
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

        {isBranchesError && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Não foi possível carregar os dados da filial.
          </p>
        )}
        {isOrthodontistsError && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Não foi possível carregar a lista de ortodontistas.
          </p>
        )}
        {/* Only claim "no credits" once the branch list has actually resolved —
            `branches` is undefined on first render, which would otherwise show a
            false zero-balance error during the loading window. */}
        {!isBranchesError && !isLoadingBranches && !hasCredits && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Sem créditos disponíveis nesta filial.
          </p>
        )}
        {uploadError && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Não foi possível enviar os arquivos. Tente novamente.
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button type="submit" disabled={!canSubmit} isLoading={isSubmitting}>
            {isSubmitting ? 'Enviando...' : 'Enviar'}
          </Button>
        </div>
      </form>
    </div>
  )
}
```

- [ ] **Step 8: Run the test file**

Run: `npx vitest run src/pages/Centro/ServiceOrders/Nova/index.test.tsx`
Expected: PASS (11 tests).

- [ ] **Step 9: Update CLAUDE.md's "Status post-4a" paragraph**

In `CLAUDE.md`, find the "Status post-4a (Service Orders real-viewing sub-project)" paragraph (search for `Status post-4a`). Its last two sentences currently read:

```
Centro's "+ Nova Ordem de Serviço" button now posts to the real backend (`POST /branches/:branchId/service_orders`, via `useCreateServiceOrderByEmail` in `src/shared/api/RealServiceOrders/`) — the orthodontist email→id lookup this was originally blocked on turned out to be unnecessary: the backend accepts the orthodontist's email directly at the request root and resolves them server-side. `service_order.patient_name` is populated with the selected orthodontist's real `name` (from `GET /users`, via the searchable select), not a real patient name — no patient name is ever collected or shown anywhere in this app (LGPD). This resolves sub-project 4d without retiring the page.
```

Replace those two sentences with:

```
Centro's "+ Nova Ordem de Serviço" button now posts to the real backend (`POST /branches/:branchId/service_orders`, via `useCreateBranchServiceOrder` in `src/shared/api/RealServiceOrders/`) — the request identifies the orthodontist by their real `orthodontist_firebase_id` (taken directly from the orthodontist selected via the searchable select), not by email. `service_order.patient_name` and `service_order.age` are real patient data, collected directly on this form (see Module Overview's "Patient data" item). This resolves sub-project 4d without retiring the page.
```

Leave the rest of that paragraph (the sentences about the "Não visualizado" badge, status, and the missing report section) exactly as they are.

- [ ] **Step 10: Full verification**

Run: `npx tsc -b && npx eslint . && npx vitest run`
Expected: typecheck clean, lint clean, full suite green.

- [ ] **Step 11: Commit**

```bash
git add src/@types/RealServiceOrder.ts src/@types/index.ts src/shared/api/RealServiceOrders/index.ts src/pages/Centro/ServiceOrders/Nova/index.tsx src/pages/Centro/ServiceOrders/Nova/index.test.tsx CLAUDE.md
git commit -m "feat: identify orthodontist by firebaseId and collect real patient data on creation"
```

---

### Task 2: Show real patient data on the OS Detail page

**Files:**
- Modify: `src/@types/RealServiceOrder.ts`
- Modify: `src/pages/ServiceOrders/RealDetail/index.tsx`
- Modify: `src/pages/ServiceOrders/RealDetail/index.test.tsx`
- Modify: `CLAUDE.md`

**Interfaces:**
- Consumes (existing, unmodified): `RealServiceOrder`'s `patientName: string` and `age: number | null` fields, `realServiceOrdersByBranchHooks.useGet` from `@/shared/api/RealServiceOrders`.
- No new exports — this task only changes what's rendered and two comments.

- [ ] **Step 1: Update `RealServiceOrder`'s field comment**

In `src/@types/RealServiceOrder.ts`, change:

```ts
  // Present on every real API response; intentionally never read or
  // rendered anywhere in the UI (LGPD — patient names must not appear).
  patientName: string
  age: number | null
```

to:

```ts
  // Real patient data, collected on Centro's creation form and shown on
  // the OS Detail page (RealServiceOrderDetailPage) — access is gated by
  // that page's existing role/ownership checks, not by omitting the data
  // from the UI.
  patientName: string
  age: number | null
```

- [ ] **Step 2: Rewrite the failing/updated test file**

In `src/pages/ServiceOrders/RealDetail/index.test.tsx`, replace the test named `'does not render patientName anywhere (LGPD)'`:

```tsx
  it('does not render patientName anywhere (LGPD)', async () => {
    renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    expect(screen.queryByText('Maria Silva')).not.toBeInTheDocument()
  })
```

with:

```tsx
  it('renders the real patient name and age', async () => {
    renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    expect(screen.getByText('Maria Silva')).toBeInTheDocument()
    expect(screen.getByText('14')).toBeInTheDocument()
  })

  it('shows a dash for age when it is null', async () => {
    server.use(
      http.get('*/service_orders/:id', () =>
        HttpResponse.json({ ...RAW_SERVICE_ORDER, age: null }),
      ),
    )
    renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    expect(screen.getByText('—')).toBeInTheDocument()
  })
```

Every other test in the file (the `RAW_SERVICE_ORDER` fixture already has `patient_name: 'Maria Silva'` and `age: 14`, unchanged) stays exactly as it is.

Run: `npx vitest run src/pages/ServiceOrders/RealDetail/index.test.tsx`
Expected: FAIL — `RealServiceOrderDetailPage` doesn't render patient name/age yet.

- [ ] **Step 3: Show the fields on the Detail page**

In `src/pages/ServiceOrders/RealDetail/index.tsx`, change the `<dl className="mt-4 grid gap-4 sm:grid-cols-2">` block from:

```tsx
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              Dentição
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">
              {DENTITION_LABEL[os.dentition]}
            </dd>
          </div>
```

to:

```tsx
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              Nome do Paciente
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">{os.patientName}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              Idade
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">{os.age ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              Dentição
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">
              {DENTITION_LABEL[os.dentition]}
            </dd>
          </div>
```

Leave the remaining three `<div>` entries in that `<dl>` (Opinião de planejamento, Enviado em, Status) exactly as they are — only the two new entries are inserted at the top.

- [ ] **Step 4: Run the test file**

Run: `npx vitest run src/pages/ServiceOrders/RealDetail/index.test.tsx`
Expected: PASS (8 tests).

- [ ] **Step 5: Rewrite CLAUDE.md's Module Overview LGPD item**

In `CLAUDE.md`, find item 5 under "Module Overview" (search for `**LGPD**`):

```
5. **LGPD**: patient names never flow through the system. Only the orthodontist's CPF/email and the Service Order number identify a case.
```

Replace with:

```
5. **Patient data**: Service Orders carry a real patient name and age (`patient_name`/`age`), collected on Centro's "New Service Order" form and shown on the OS Detail page (`RealServiceOrderDetailPage`, for Centro/Orto) — access is gated by that page's existing role/ownership checks (see "Auth & Roles"), not by omitting the data from the UI. (Earlier revisions of this module avoided collecting real patient data entirely; that changed once the real backend's contract required it.)
```

- [ ] **Step 6: Full verification**

Run: `npx tsc -b && npx eslint . && npx vitest run`
Expected: typecheck clean, lint clean, full suite green.

- [ ] **Step 7: Commit**

```bash
git add src/@types/RealServiceOrder.ts src/pages/ServiceOrders/RealDetail/index.tsx src/pages/ServiceOrders/RealDetail/index.test.tsx CLAUDE.md
git commit -m "feat: show real patient name and age on the OS Detail page"
```
