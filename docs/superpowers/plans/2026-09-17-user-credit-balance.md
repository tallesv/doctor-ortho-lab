# Real, Per-User Credit Balance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the hardcoded, never-decrementing per-branch credit stub with a real per-Documentation-Center-account credit balance, spent (1 credit) before every OS creation attempt.

**Architecture:** Two new bespoke hooks (`useUserCreditQuery`, `useUpdateUserCreditMutation`) read/write the real `credit_amount` field already on the shared User model (confirmed live in the sibling `doctor-ortho` product's own paid-report flow) via the existing `GET`/`PATCH /users/:firebaseId` endpoints. The New Service Order form deducts 1 credit as the very first step of `onSubmit`, before patient resolution, file uploads, or OS creation — matching doctor-ortho's own check-then-deduct-then-act ordering exactly. The Ordens de Serviço list page's credit summary moves from being branch-scoped to account-scoped. The old stub (`STUB_CREDIT_BALANCE`, `Branch.creditBalance`, `Branch.documentationCenterName`) is deleted entirely, not deprecated alongside the new mechanism.

**Tech Stack:** React + TypeScript, TanStack Query, Zod/React Hook Form (unchanged in this plan), Vitest + Testing Library + MSW.

**Spec:** `docs/superpowers/specs/2026-09-17-user-credit-balance-design.md`

## Global Constraints

- New API calls go through the existing `api<T>()` wrapper (`src/client/api.ts`) — no new HTTP client.
- `useUserCreditQuery`/`useUpdateUserCreditMutation` are bespoke hooks (raw `useQuery`/`useMutation`), not `createResourceHooks` — same reasoning already documented for `useCreateBranchServiceOrder`/`useCreatePatientMutation`: the real endpoint's body/response is flat and unwrapped, which the factory can't express without also forcing its `paramKey` wrapping behavior.
- `useUpdateUserCreditMutation` has **no toast** — it's one step inside the New Service Order form's larger submit flow, which owns its own success/error messaging (same precedent as `useFileUpload`/`useCreatePatientMutation`).
- The credit balance is decremented **before** attempting to create the OS (not after) — confirmed decision, matches doctor-ortho's own ordering and accepted risk (a failure later in the flow, after a successful deduction, costs the user a credit for nothing — this is intentional, not a bug to fix).
- All new user-facing strings are Brazilian Portuguese, matching the rest of this form.
- `Task 2` deliberately makes `npm run build` fail at exactly two known call sites (`Nova/index.tsx`, `Centro/ServiceOrders/index.tsx`) until Tasks 3 and 4 land — this is expected, not a defect. Every task still runs its own `npm run lint` clean and its own new/modified test file(s) green; the whole-project `npm run build`/`npm test` gate only has to be green starting at the end of Task 4.

---

### Task 1: `useUserCreditQuery` and `useUpdateUserCreditMutation`

**Files:**
- Create: `src/shared/api/Users/useUserCreditQuery.ts`
- Create: `src/shared/api/Users/useUpdateUserCreditMutation.ts`
- Create: `src/shared/api/Users/useUpdateUserCreditMutation.test.tsx`

**Interfaces:**
- Produces: `useUserCreditQuery(firebaseId: string | undefined)` — TanStack Query hook returning `{ creditAmount: number | null }`, disabled while `firebaseId` is falsy.
- Produces: `useUpdateUserCreditMutation()` — TanStack Mutation hook. `mutate`/`mutateAsync` take `UpdateUserCreditInput { firebaseId: string; creditAmount: number }`, resolve to nothing meaningful (the caller already knows the new value it sent). On success, invalidates the `['user-credit', firebaseId]` query key.

`useUserCreditQuery` gets no standalone test file — matches this codebase's established precedent for thin fetch-wrapper hooks (`useOrthodontistsQuery`, `usePatientsQuery` have none either); it's exercised through its page consumers' tests in Tasks 3 and 4. Verify it with a type-check only.

- [ ] **Step 1: Write the failing test for the mutation**

Create `src/shared/api/Users/useUpdateUserCreditMutation.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useUpdateUserCreditMutation } from './useUpdateUserCreditMutation'
import { api } from '@/client/api'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/client/api')

const mockedApi = vi.mocked(api)

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
  return { Wrapper, invalidateSpy }
}

describe('useUpdateUserCreditMutation', () => {
  beforeEach(() => {
    mockedApi.mockReset()
  })

  it('sends a flat PATCH with the new credit_amount to /users/:firebaseId', async () => {
    mockedApi.mockResolvedValue({})
    const { Wrapper } = createWrapper()

    const { result } = renderHook(() => useUpdateUserCreditMutation(), { wrapper: Wrapper })

    result.current.mutate({ firebaseId: 'firebase_centro_1', creditAmount: 9 })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(mockedApi).toHaveBeenCalledWith('/users/firebase_centro_1', {
      method: 'PATCH',
      body: JSON.stringify({ credit_amount: 9 }),
    })
  })

  it('invalidates the user-credit query for that firebaseId on success', async () => {
    mockedApi.mockResolvedValue({})
    const { Wrapper, invalidateSpy } = createWrapper()

    const { result } = renderHook(() => useUpdateUserCreditMutation(), { wrapper: Wrapper })

    result.current.mutate({ firebaseId: 'firebase_centro_1', creditAmount: 9 })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['user-credit', 'firebase_centro_1'] })
  })

  it('rejects when the request fails, without a toast', async () => {
    mockedApi.mockRejectedValue(new Error('failed'))
    const { Wrapper } = createWrapper()

    const { result } = renderHook(() => useUpdateUserCreditMutation(), { wrapper: Wrapper })

    result.current.mutate({ firebaseId: 'firebase_centro_1', creditAmount: 9 })

    await waitFor(() => expect(result.current.isError).toBe(true))
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/shared/api/Users/useUpdateUserCreditMutation.test.tsx`
Expected: FAIL — `Failed to resolve import "./useUpdateUserCreditMutation"` (the file doesn't exist yet).

- [ ] **Step 3: Write the query hook**

Create `src/shared/api/Users/useUserCreditQuery.ts`:

```ts
import { useQuery } from '@tanstack/react-query'
import { api } from '@/client/api'
import { keysToCamelCase } from '@/shared/api/caseTransform'

interface UserCredit {
  creditAmount: number | null
}

// Same endpoint src/hooks/auth.tsx already calls for role resolution — this
// is an independent, separate fetch (not threaded through auth context),
// matching this codebase's "one hook per concern" convention.
export function useUserCreditQuery(firebaseId: string | undefined) {
  return useQuery({
    queryKey: ['user-credit', firebaseId],
    queryFn: async () => {
      const data = await api<unknown>(`/users/${firebaseId}`)
      return keysToCamelCase<UserCredit>(data)
    },
    enabled: Boolean(firebaseId),
  })
}
```

- [ ] **Step 4: Write the mutation hook**

Create `src/shared/api/Users/useUpdateUserCreditMutation.ts`:

```ts
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/client/api'

export interface UpdateUserCreditInput {
  firebaseId: string
  creditAmount: number
}

// Silent — no toast. One step inside the New Service Order form's larger
// submit flow, which owns its own success/error messaging (same precedent
// as useFileUpload/useCreatePatientMutation). No dedicated spend endpoint
// exists — this sends the client-computed absolute new value, matching
// doctor-ortho's own accepted approach for the same field.
export function useUpdateUserCreditMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ firebaseId, creditAmount }: UpdateUserCreditInput) =>
      api(`/users/${firebaseId}`, {
        method: 'PATCH',
        body: JSON.stringify({ credit_amount: creditAmount }),
      }),
    onSuccess: (_data, { firebaseId }) => {
      queryClient.invalidateQueries({ queryKey: ['user-credit', firebaseId] })
    },
  })
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `npx vitest run src/shared/api/Users/useUpdateUserCreditMutation.test.tsx`
Expected: PASS (3 tests).

- [ ] **Step 6: Type-check both new files**

Run: `npx tsc -b --noEmit`
Expected: no errors from either new file (this task doesn't touch any consumer, so the whole project should still type-check cleanly at this point — this is the last task before Task 2 intentionally introduces the known build gap).

- [ ] **Step 7: Lint, then commit**

```bash
npm run lint
git add src/shared/api/Users/useUserCreditQuery.ts src/shared/api/Users/useUpdateUserCreditMutation.ts src/shared/api/Users/useUpdateUserCreditMutation.test.tsx
git commit -m "feat: add useUserCreditQuery and useUpdateUserCreditMutation hooks"
```

---

### Task 2: Remove the credit stub entirely

**Files:**
- Modify: `src/@types/Branch.ts`
- Modify: `src/shared/api/Branches/index.ts`
- Modify: `src/pages/Centro/Branches/EditBranchModal.test.tsx`

**Interfaces:**
- Removes: `Branch.creditBalance`, `Branch.documentationCenterName`, `STUB_CREDIT_BALANCE`, `STUB_DOCUMENTATION_CENTER_NAME` — nothing produces these anymore.
- Consumes nothing from Task 1.

This task has no new tests of its own — it's a pure deletion, verified by confirming the *known* resulting build errors (and only those) below. `src/shared/api/Branches/index.ts` has no dedicated test file today (confirmed) — it's exercised through its consumer pages' tests, two of which (`Nova/index.test.tsx`, `Centro/ServiceOrders/index.test.tsx`) are rewritten in Tasks 3–4 to stop depending on the stub.

- [ ] **Step 1: Remove the stub fields from the `Branch` type**

In `src/@types/Branch.ts`, replace the whole file with:

```ts
export interface Branch {
  id: string
  documentationCenterId: string
  name: string
  createdAt: string
}

export interface CreateBranchInput {
  firebaseId: string
  name: string
}
```

- [ ] **Step 2: Remove the stub wrapping from the Branches API domain**

Replace the whole of `src/shared/api/Branches/index.ts` with:

```ts
import { createResourceHooks } from '@/shared/api/createResourceHooks'
import type { Branch, CreateBranchInput } from '@/@types'

export const branchHooks = createResourceHooks<Branch, CreateBranchInput>('branches', {
  entityLabel: 'Filial',
  paramKey: 'branch',
  collectionPath: '/users/{firebaseId}/branches',
})
```

- [ ] **Step 3: Fix the one test fixture that also breaks**

In `src/pages/Centro/Branches/EditBranchModal.test.tsx`, the `BRANCH: Branch` object literal (near the top of the file) currently includes the two removed fields. Remove those two lines:

```ts
const BRANCH: Branch = {
  id: '5',
  documentationCenterId: '4',
  name: 'Filial Moema',
  createdAt: '2026-02-01T00:00:00.000Z',
}
```

- [ ] **Step 4: Run `EditBranchModal`'s tests to confirm this one fix is complete**

Run: `npx vitest run src/pages/Centro/Branches/EditBranchModal.test.tsx`
Expected: PASS (all tests) — this file has no other dependency on the removed fields.

- [ ] **Step 5: Confirm the build fails with exactly the two expected errors**

Run: `npm run build`
Expected: FAILS with exactly two TypeScript errors, both "Property 'creditBalance' does not exist on type 'Branch'" (or "is missing" — the exact wording tsc uses) — one at `src/pages/Centro/ServiceOrders/Nova/index.tsx` (the `hasCredits` line reading `branch?.creditBalance`) and one at `src/pages/Centro/ServiceOrders/index.tsx` (the `selectedBranch.creditBalance` line). This is expected and correct — Tasks 3 and 4 fix these two call sites. Confirm there are no *other* errors beyond these two.

- [ ] **Step 6: Lint, then commit**

Run `npm run lint` — expect clean (this task didn't touch anything lint would flag). Then:

```bash
git add src/@types/Branch.ts src/shared/api/Branches/index.ts src/pages/Centro/Branches/EditBranchModal.test.tsx
git commit -m "feat: remove the hardcoded per-branch credit stub"
```

---

### Task 3: Credit check and deduction in the New Service Order form

**Files:**
- Modify: `src/pages/Centro/ServiceOrders/Nova/index.tsx`
- Modify: `src/pages/Centro/ServiceOrders/Nova/index.test.tsx`

**Interfaces:**
- Consumes: `useUserCreditQuery` (Task 1), `useUpdateUserCreditMutation`/`UpdateUserCreditInput` (Task 1).
- Produces: nothing other tasks depend on.

This is the task that resolves Task 2's known `Nova/index.tsx` build error. It's staged as two commits: (A) swap the credit *source* from branch to account and add the new loading/error states, without touching `onSubmit` yet; (B) wire the actual deduction into `onSubmit` and update every test that exercises a full submission.

#### Stage A — Account-sourced credit gating (no `onSubmit` change yet)

- [ ] **Step 1: Write the failing tests for the new gating states**

In `src/pages/Centro/ServiceOrders/Nova/index.test.tsx`:

Add a default credit-balance handler to the shared `server` (alongside the existing `branches`/`users`/`patients` handlers) so every test that merely renders the page — not just the credit-specific ones — has something to receive. Add this to the `setupServer(...)` call:

```ts
http.get('*/users/:firebaseId', () =>
  HttpResponse.json({
    id: 2,
    name: 'Centro Exemplo',
    email: 'centro@exemplo.com.br',
    firebase_id: 'firebase_doccenter_1',
    admin: false,
    user_type: 'documentation_center',
    credit_amount: 10,
  }),
),
http.patch('*/users/:firebaseId', () => HttpResponse.json({})),
```

(`firebase_doccenter_1` matches `renderPage`'s existing `mockedUseAuth` return value — the Documentation Center's own uid, not an orthodontist's.)

Replace the two existing tests that reference the old branch-scoped message, and add one new test for the credit-loading race, by replacing this block:

```ts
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
```

with:

```ts
  it('does not claim the user has no credits while the credit balance is still loading', async () => {
    let resolveCredit: () => void = () => {}
    const handlerReady = new Promise<void>((markReady) => {
      server.use(
        http.get('*/users/:firebaseId', async () => {
          markReady()
          await new Promise<void>((resolve) => {
            resolveCredit = resolve
          })
          return HttpResponse.json({ credit_amount: 10 })
        }),
      )
    })
    renderPage(LOCAL_BRANCH.id)

    expect(screen.queryByText('Você não possui créditos suficientes.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()

    await handlerReady
    resolveCredit()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enviar' })).toBeEnabled())
    expect(screen.queryByText('Você não possui créditos suficientes.')).not.toBeInTheDocument()
  })

  it('shows a distinct error message and disables submit when the branch fails to load', async () => {
    server.use(http.get('*/users/:firebaseId/branches', () => new HttpResponse(null, { status: 500 })))
    renderPage(LOCAL_BRANCH.id)

    expect(
      await screen.findByText('Não foi possível carregar os dados da filial.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Você não possui créditos suficientes.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()
  })

  it('shows an error message and disables submit when the credit balance fails to load', async () => {
    server.use(http.get('*/users/:firebaseId', () => new HttpResponse(null, { status: 500 })))
    renderPage(LOCAL_BRANCH.id)

    expect(
      await screen.findByText('Não foi possível carregar o saldo de créditos.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()
  })

  it('shows a zero-credits message and disables submit when the account has no credits', async () => {
    server.use(
      http.get('*/users/:firebaseId', () => HttpResponse.json({ credit_amount: 0 })),
    )
    renderPage(LOCAL_BRANCH.id)

    expect(
      await screen.findByText('Você não possui créditos suficientes.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()
  })
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/pages/Centro/ServiceOrders/Nova/index.test.tsx -t "credit"`
Expected: FAIL — the handler for bare `*/users/:firebaseId` doesn't exist in production code's expectations yet (the component still reads `branch?.creditBalance`, which no longer exists on `Branch` as of Task 2 — this file currently doesn't even compile). Confirm the failures are about the missing new behavior, not an unrelated crash.

- [ ] **Step 3: Wire the account-sourced credit query into the component**

In `src/pages/Centro/ServiceOrders/Nova/index.tsx`, add the import:

```ts
import { useUserCreditQuery } from '@/shared/api/Users/useUserCreditQuery'
import { useUpdateUserCreditMutation } from '@/shared/api/Users/useUpdateUserCreditMutation'
```

Replace:

```ts
  const branch = branches?.find((b) => b.id === branchId)
  const hasCredits = (branch?.creditBalance ?? 0) > 0
```

with:

```ts
  const branch = branches?.find((b) => b.id === branchId)

  const {
    data: userCredit,
    isLoading: isLoadingCredit,
    isError: isCreditError,
  } = useUserCreditQuery(user?.uid)
  const updateUserCredit = useUpdateUserCreditMutation()

  const creditAmount = userCredit?.creditAmount ?? 0
  const hasCredits = creditAmount > 0
```

Replace `canSubmit`:

```ts
  const canSubmit =
    hasCredits && !isBranchesError && !isOrthodontistsError && !isLoadingOrthodontists
```

with:

```ts
  const canSubmit =
    hasCredits &&
    !isBranchesError &&
    !isOrthodontistsError &&
    !isLoadingOrthodontists &&
    !isCreditError &&
    !isLoadingCredit
```

Add `updateUserCredit.isPending` to `isSubmitting`:

```ts
  const isSubmitting =
    isCreating ||
    updateUserCredit.isPending ||
    createPatient.isPending ||
    upperArchUpload.isPending ||
    lowerArchUpload.isPending ||
    teleRxUpload.isPending ||
    image1Upload.isPending ||
    image2Upload.isPending ||
    image3Upload.isPending
```

Add a `creditError` state alongside the existing `uploadError`/`patientError`:

```ts
  const [uploadError, setUploadError] = useState(false)
  const [patientError, setPatientError] = useState(false)
  const [creditError, setCreditError] = useState(false)
```

Replace the zero-credits message block:

```tsx
        {/* Only claim "no credits" once the branch list has actually resolved —
            `branches` is undefined on first render, which would otherwise show a
            false zero-balance error during the loading window. */}
        {!isBranchesError && !isLoadingBranches && !hasCredits && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Sem créditos disponíveis nesta filial.
          </p>
        )}
```

with:

```tsx
        {isCreditError && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Não foi possível carregar o saldo de créditos.
          </p>
        )}
        {/* Only claim "no credits" once the credit balance has actually
            resolved — it's undefined on first render, which would otherwise
            show a false zero-balance error during the loading window. */}
        {!isCreditError && !isLoadingCredit && !hasCredits && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Você não possui créditos suficientes.
          </p>
        )}
        {creditError && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Não foi possível utilizar seu crédito. Tente novamente.
          </p>
        )}
```

(`onSubmit` itself is untouched in this stage — it still doesn't call `updateUserCredit`, and `creditError`/`setCreditError` aren't referenced there yet. That's Stage B. Don't run `npm run build` yet: `onSubmit` doesn't use the new mutation/state yet, but nothing there references anything removed either, so the file itself compiles at this point — only the whole-project build gate is still deferred to Stage B, per this task's own two-commit structure.)

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/pages/Centro/ServiceOrders/Nova/index.test.tsx -t "credit"`
Expected: PASS (4 tests: loading race, branch-load-error no longer shows the old message, credit-load-error, zero-credits).

- [ ] **Step 5: Commit**

```bash
git add src/pages/Centro/ServiceOrders/Nova/index.tsx src/pages/Centro/ServiceOrders/Nova/index.test.tsx
git commit -m "feat: source New Service Order credit gating from the account balance"
```

#### Stage B — Deduct the credit in `onSubmit`

- [ ] **Step 1: Update the existing submission tests and add new ones for the deduction step**

In `src/pages/Centro/ServiceOrders/Nova/index.test.tsx`:

In the existing test `'creates the service order with the real request shape and returns to the list'`, add a captured PATCH assertion. Add this alongside the existing `server.use(...)` handlers in that test:

```ts
    let capturedCreditPatchBody: unknown = null
```

and add a handler:

```ts
      http.patch('*/users/:firebaseId', async ({ request }) => {
        capturedCreditPatchBody = await request.json()
        return HttpResponse.json({})
      }),
```

and after the existing assertions in that test, add:

```ts
    expect(capturedCreditPatchBody).toEqual({ credit_amount: 9 })
```

(The default mock in Stage A sets `credit_amount: 10`; a successful submit must send `9`.)

Add three new tests, after that same test:

```ts
  it('deducts the credit before creating the service order, not after', async () => {
    const user = userEvent.setup()
    let creditPatchCalled = false
    let osCreateCalled = false
    server.use(
      http.patch('*/users/:firebaseId', () => {
        creditPatchCalled = true
        expect(osCreateCalled).toBe(false)
        return HttpResponse.json({})
      }),
      http.post('*/branches/:branchId/service_orders', () => {
        osCreateCalled = true
        expect(creditPatchCalled).toBe(true)
        return HttpResponse.json(rawServiceOrder())
      }),
    )
    renderPage(LOCAL_BRANCH.id)

    await fillRequiredFields(user, 'OS-01111')
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('lista de ordens')).toBeInTheDocument()
    expect(creditPatchCalled).toBe(true)
    expect(osCreateCalled).toBe(true)
  })

  it('shows an inline error and does not create the patient or the service order when the credit deduction fails', async () => {
    const user = userEvent.setup()
    let patientCreateCalled = false
    let osCreateCalled = false
    server.use(
      http.patch('*/users/:firebaseId', () => new HttpResponse(null, { status: 500 })),
      http.post('*/users/:firebaseId/patients', () => {
        patientCreateCalled = true
        return HttpResponse.json({
          id: 777,
          name: 'Maria Silva',
          gender: 'Feminino',
          age: 14,
          user_id: 1,
          created_at: '2026-08-18T10:00:00.000Z',
          updated_at: '2026-08-18T10:00:00.000Z',
        })
      }),
      http.post('*/branches/:branchId/service_orders', () => {
        osCreateCalled = true
        return HttpResponse.json(rawServiceOrder())
      }),
    )
    renderPage(LOCAL_BRANCH.id)

    await fillRequiredFields(user, 'OS-01212')
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(
      await screen.findByText('Não foi possível utilizar seu crédito. Tente novamente.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('lista de ordens')).not.toBeInTheDocument()
    expect(patientCreateCalled).toBe(false)
    expect(osCreateCalled).toBe(false)
  })
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/pages/Centro/ServiceOrders/Nova/index.test.tsx`
Expected: FAIL — `onSubmit` doesn't call `updateUserCredit` yet, so no PATCH request is ever made; the new tests fail on that, and the modified "real request shape" test fails on the new `capturedCreditPatchBody` assertion (`toEqual({ credit_amount: 9 })` vs. `null`).

- [ ] **Step 3: Deduct the credit as the first step of `onSubmit`**

In `src/pages/Centro/ServiceOrders/Nova/index.tsx`, replace the start of `onSubmit`:

```ts
  async function onSubmit(values: NewServiceOrderFormValues) {
    setUploadError(false)
    setPatientError(false)

    let patientId: string
```

with:

```ts
  async function onSubmit(values: NewServiceOrderFormValues) {
    setUploadError(false)
    setPatientError(false)
    setCreditError(false)

    try {
      await updateUserCredit.mutateAsync({
        firebaseId: user!.uid,
        creditAmount: creditAmount - 1,
      })
    } catch {
      setCreditError(true)
      return
    }

    let patientId: string
```

(`user` is the existing `useAuth()` binding already destructured at the top of this component; it's non-null here since this page sits behind `ProtectedRoute`, hence the `!`. Everything from `let patientId: string` through the end of the function — patient resolution, file uploads, the final `mutate(...)` call — stays exactly as it is today.)

- [ ] **Step 4: Run the full test file to verify everything passes**

Run: `npx vitest run src/pages/Centro/ServiceOrders/Nova/index.test.tsx`
Expected: PASS — every test in the file, old and new (this file should now have 3 more tests than it started this task with: the credit-loading-race replacement, credit-load-error, zero-credits from Stage A, plus deduct-before-create and deduction-failure from this stage — net of the two tests removed/replaced in Stage A).

- [ ] **Step 5: Lint, build, and run the full suite**

```bash
npm run lint
npm run build
npm test
```

Expected: all clean, all green. This is the point where `Nova/index.tsx`'s half of Task 2's known build gap closes — `Centro/ServiceOrders/index.tsx`'s half (Task 4) still needs fixing, so `npm run build` here is expected to show exactly one remaining error (the `Centro/ServiceOrders/index.tsx` one) — confirm it's only that one.

- [ ] **Step 6: Commit**

```bash
git add src/pages/Centro/ServiceOrders/Nova/index.tsx src/pages/Centro/ServiceOrders/Nova/index.test.tsx
git commit -m "feat: deduct the account credit before creating a service order"
```

---

### Task 4: Account-scoped credit display on the Ordens de Serviço list page

**Files:**
- Modify: `src/pages/Centro/ServiceOrders/index.tsx`
- Modify: `src/pages/Centro/ServiceOrders/index.test.tsx`

**Interfaces:**
- Consumes: `useUserCreditQuery` (Task 1).
- Produces: nothing other tasks depend on. Independent of Task 3 (different file; both only share Task 1's query hook).

This is the task that resolves Task 2's other known build error (`selectedBranch.creditBalance`).

- [ ] **Step 1: Write the failing tests**

In `src/pages/Centro/ServiceOrders/index.test.tsx`, remove the `STUB_CREDIT_BALANCE` import (no longer exists) and add a mocked credit endpoint to the shared `server`:

```ts
import CentroServiceOrdersPage from './index'
import { useAuth } from '@/hooks/auth'
```

(remove the `import { STUB_CREDIT_BALANCE } from '@/shared/api/Branches'` line entirely)

Add to the `setupServer(...)` call:

```ts
const server = setupServer(
  http.get('*/users/:firebaseId/branches', () => HttpResponse.json(LOCAL_BRANCHES)),
  http.get('*/branches/:branchId/service_orders', ({ params }) => {
    if (params.branchId === 'branch-1') return HttpResponse.json(BRANCH_1_ORDERS)
    if (params.branchId === 'branch-2') return HttpResponse.json(BRANCH_2_ORDERS)
    return HttpResponse.json([])
  }),
  http.get('*/users/:firebaseId', () => HttpResponse.json({ credit_amount: 42 })),
)
```

Replace the two tests that reference the old stub:

```ts
  it('shows the branch cards but no default selection, table, or new-OS button on first render', async () => {
    renderPage()

    expect(await screen.findByRole('button', { name: 'Unidade Matriz' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Unidade Sul' })).toBeInTheDocument()

    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '+ Nova Ordem de Serviço' })).not.toBeInTheDocument()
    expect(screen.queryByText(String(STUB_CREDIT_BALANCE))).not.toBeInTheDocument()
  })
```

with:

```ts
  it('shows the branch cards, no default selection, and no new-OS button on first render, but does show the account credit balance', async () => {
    renderPage()

    expect(await screen.findByRole('button', { name: 'Unidade Matriz' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Unidade Sul' })).toBeInTheDocument()

    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '+ Nova Ordem de Serviço' })).not.toBeInTheDocument()
    expect(await screen.findByText('42')).toBeInTheDocument()
  })
```

and:

```ts
  it('shows the credits available and the new-OS button once a branch is selected', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Unidade Matriz' }))

    await waitFor(() =>
      expect(screen.getByText(String(STUB_CREDIT_BALANCE))).toBeInTheDocument(),
    )
    expect(screen.getByRole('link', { name: '+ Nova Ordem de Serviço' })).toHaveAttribute(
      'href',
      '/centro/ordens-de-servico/nova?branchId=branch-1',
    )
  })
```

with:

```ts
  it('keeps showing the account credit balance and shows the new-OS button once a branch is selected', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('42')
    await user.click(await screen.findByRole('button', { name: 'Unidade Matriz' }))

    expect(screen.getByText('42')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '+ Nova Ordem de Serviço' })).toHaveAttribute(
      'href',
      '/centro/ordens-de-servico/nova?branchId=branch-1',
    )
  })
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/pages/Centro/ServiceOrders/index.test.tsx -t "credit balance"`
Expected: FAIL (and likely a compile error, since `src/pages/Centro/ServiceOrders/index.tsx` still reads `selectedBranch.creditBalance`, which doesn't exist as of Task 2).

- [ ] **Step 3: Move the credit display out of the branch-selection block**

In `src/pages/Centro/ServiceOrders/index.tsx`, add the import:

```ts
import { useUserCreditQuery } from '@/shared/api/Users/useUserCreditQuery'
```

Add the query call, right after the existing `branchHooks.useList(...)` call:

```ts
  const { data: userCredit } = useUserCreditQuery(user?.uid)
```

Replace:

```tsx
      {selectedBranchId && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4">
            {selectedBranch && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
                Créditos disponíveis: <strong>{selectedBranch.creditBalance}</strong>
              </div>
            )}

            <Link
              to={`/centro/ordens-de-servico/nova?branchId=${selectedBranchId}`}
              className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600"
            >
              + Nova Ordem de Serviço
            </Link>
          </div>
```

with:

```tsx
      {userCredit && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
          Créditos disponíveis: <strong>{userCredit.creditAmount ?? 0}</strong>
        </div>
      )}

      {selectedBranchId && (
        <>
          <div className="flex justify-end">
            <Link
              to={`/centro/ordens-de-servico/nova?branchId=${selectedBranchId}`}
              className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600"
            >
              + Nova Ordem de Serviço
            </Link>
          </div>
```

(The credit box now renders unconditionally once the query resolves, ahead of the `{selectedBranchId && ...}` block entirely — not nested inside it. `selectedBranch` may now be unused elsewhere in the file; if so, remove that `const` too — check before deleting, since nothing else in this plan reads it, but confirm against the actual current file rather than assuming.)

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/pages/Centro/ServiceOrders/index.test.tsx`
Expected: PASS — every test in the file.

- [ ] **Step 5: Lint, build, and run the full suite**

```bash
npm run lint
npm run build
npm test
```

Expected: everything clean and green — this is the point where Task 2's build gap fully closes (both known call sites are now fixed).

- [ ] **Step 6: Commit**

```bash
git add src/pages/Centro/ServiceOrders/index.tsx src/pages/Centro/ServiceOrders/index.test.tsx
git commit -m "feat: show the account credit balance on Ordens de Serviço, independent of branch selection"
```

---

### Task 5: `CLAUDE.md` updates

**Files:**
- Modify: `CLAUDE.md`

**Interfaces:** none — documentation only.

- [ ] **Step 1: Update Module Overview item 1**

Find this line:

```
1. A Documentation Center has N **branches**, each with its own independent credit pool (packs of 250/500 credits).
```

Replace with:

```
1. A Documentation Center has N **branches**. Credits are **not** per-branch — each Documentation Center *account* has one credit balance (the real, shared `credit_amount` field on the User model, the same one the main Doctor Ortho product already spends against for its own paid-report flow), and creating an OS from any of that account's branches costs 1 credit from that single balance. *(Until 2026-09-17 this was a hardcoded, always-100, never-decrementing client-side stub — `src/@types/Branch.ts`'s `creditBalance` field never reflected anything real. Resolves Open Decisions #3/#4.)*
```

- [ ] **Step 2: Resolve Open Decisions #3 and #4**

Find:

```
3. Is there an existing credit ledger mechanism to reuse, or does this module need its own?
4. Credit pack purchases (250/500) — dedicated screen, or part of an existing billing area?
```

Replace with:

```
3. ~~Is there an existing credit ledger mechanism to reuse, or does this module need its own?~~ Resolved 2026-09-17. Reuses the real `credit_amount` field already on the shared User model and already spent against by doctor-ortho's own paid-report flow (`PATCH /users/:firebaseId` with the client-computed decremented value — no dedicated spend endpoint, no atomic server-side decrement, matching doctor-ortho's own accepted tradeoff exactly). See `src/shared/api/Users/useUserCreditQuery.ts` and `useUpdateUserCreditMutation.ts`.
4. ~~Credit pack purchases (250/500) — dedicated screen, or part of an existing billing area?~~ Resolved 2026-09-17: not needed in this module. Since credits are now the same account-level balance doctor-ortho already manages, buying more (if ever needed here) goes through doctor-ortho's own existing purchase flow, not a new screen in this app.
```

- [ ] **Step 3: Also check the Service Order Flow section for stale per-branch credit wording**

Search `CLAUDE.md` for "crédito" and "credit" outside the two edits above (e.g. the "A credits-remaining summary for the selected branch" bullet in the Service Order Flow section, if still worded that way). Update any such line to say the summary is account-scoped, not branch-scoped, consistent with Task 4's actual UI change. Read the surrounding context before editing — this plan doesn't reproduce that bullet's exact current text since it may have shifted since this plan was written; match its existing voice/format.

- [ ] **Step 4: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: update CLAUDE.md for the real per-user credit balance"
```

## Post-plan note

Per the design spec's non-goals: no credit-purchase UI is added to this module, no navbar display, no change to doctor-ortho itself, and no retroactive handling for Service Orders created while the stub was live.
