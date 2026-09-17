# Real, Per-User Credit Balance Replaces the Branch Credit Stub — Design

## Context

Centro's OS creation flow already *looks* like it enforces credits — `src/pages/Centro/ServiceOrders/Nova/index.tsx` checks `branch.creditBalance > 0` before allowing submit — but this has never been real. `src/@types/Branch.ts` documents `creditBalance`/`documentationCenterName` as "client-side-only stubs — the real API returns neither field," and `src/shared/api/Branches/index.ts` hardcodes `STUB_CREDIT_BALANCE = 100` onto every branch via `withStubFields`, forever, never decrementing. This resolves Open Decisions #3/#4 in `CLAUDE.md` by replacing the stub with a real mechanism instead of building a new one.

Confirmed by researching the sibling `doctor-ortho` repo (same Rails backend, same User model): a real, working "spend 1 credit" flow already exists there today, for its own paid-report feature (`src/pages/Reports/index.tsx`'s `handlePayForReport`):
- The credit balance is a flat `credit_amount: number | null` field directly on the User record, returned by `GET /users/:firebaseId` — the exact same endpoint `doctor-ortho-lab`'s own `src/hooks/auth.tsx` already calls for role resolution (it just discards everything except role today).
- Spending is: check `credit_amount >= cost` client-side, then a plain generic update — `PUT /users/:firebaseId` with `{ credit_amount: credit_amount - cost }` (doctor-ortho's own HTTP verb; this app uses PATCH for the same generic-update pattern elsewhere, e.g. `PATCH /service_orders/:id`, so this design uses PATCH instead — same backend, both verbs map to the same Rails `update` action).
- There is no atomic server-side decrement or dedicated spend endpoint — the client computes and sends the new absolute value. This is an accepted, already-shipped tradeoff in doctor-ortho, not something this design introduces.

Decided with Talles: this is a **per-Documentation-Center-account** balance (the currently logged-in user in this module — always a `documentation_center`-type account when creating an OS), **replacing** the branch-level stub entirely, not sitting alongside it. Credit is deducted **before** attempting to create the OS (matching doctor-ortho's own ordering exactly, accepting the same risk profile: a failure partway through OS creation after a successful deduction costs the user a credit for nothing). Display is scoped to the one place that already shows it (Centro's Ordens de Serviço page) — no navbar addition.

## A. Data layer

New file `src/shared/api/Users/useUserCreditQuery.ts` — bespoke (not `createResourceHooks`), same reasoning as `useCreatePatientMutation`: the real endpoint returns the full flat user record, and `createResourceHooks`'s camelCase transform is only available bundled with its `paramKey` body-wrapping, which this endpoint doesn't use.

```ts
import { useQuery } from '@tanstack/react-query'
import { api } from '@/client/api'
import { keysToCamelCase } from '@/shared/api/caseTransform'

interface UserCredit {
  creditAmount: number | null
}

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

New file `src/shared/api/Users/useUpdateUserCreditMutation.ts` — silent (no toast), matching `useCreatePatientMutation`/`useFileUpload`'s precedent for a mutation used as one step inside a larger page-level flow that owns its own success/error messaging. Invalidates the credit query on success so any other mounted consumer picks up the new balance.

```ts
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/client/api'

export interface UpdateUserCreditInput {
  firebaseId: string
  creditAmount: number
}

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

## B. Cleanup — remove the stub entirely

`src/@types/Branch.ts`: delete `documentationCenterName` and `creditBalance` fields and their explanatory comment. `Branch` becomes just `{ id, documentationCenterId, name, createdAt }`.

`src/shared/api/Branches/index.ts`: delete `STUB_CREDIT_BALANCE`, `STUB_DOCUMENTATION_CENTER_NAME`, `withStubFields`, and the wrapped `useList`/`useGet`/`useCreate`/`useUpdate` overrides — `branchHooks` becomes exactly `baseBranchHooks` (or the export can just re-export `createResourceHooks(...)` directly; either is fine, whichever reads more naturally once the wrapping is gone).

Confirmed via grep: `documentationCenterName` has zero real usage anywhere beyond the stub itself. `creditBalance` is used in exactly two places, both covered below.

## C. New Service Order form (`Nova/index.tsx`)

Replace the branch-sourced credit check with the account-sourced one:

```ts
const { user } = useAuth()
// ...
const {
  data: userCredit,
  isLoading: isLoadingCredit,
  isError: isCreditError,
} = useUserCreditQuery(user?.uid)
const updateUserCredit = useUpdateUserCreditMutation()

const creditAmount = userCredit?.creditAmount ?? 0
const hasCredits = creditAmount > 0
```

`canSubmit` gains the credit query's loading/error state, same pattern as the existing branches/orthodontists checks:

```ts
const canSubmit =
  hasCredits &&
  !isBranchesError &&
  !isOrthodontistsError &&
  !isLoadingOrthodontists &&
  !isCreditError &&
  !isLoadingCredit
```

`isSubmitting` gains `updateUserCredit.isPending`.

The zero-credits message's guard changes from branch-loading state to credit-loading state, and drops the "nesta filial" framing since the balance is account-wide now:

```tsx
{!isCreditError && !isLoadingCredit && !hasCredits && (
  <p className="text-sm text-red-600 dark:text-red-400">
    Você não possui créditos suficientes.
  </p>
)}
```

A new inline error, matching the existing `uploadError`/`patientError` pattern, for when the deduction itself fails:

```tsx
{creditError && (
  <p className="text-sm text-red-600 dark:text-red-400">
    Não foi possível utilizar seu crédito. Tente novamente.
  </p>
)}
```

And a new error message for the credit query itself failing to load (mirrors `isOrthodontistsError`'s existing message):

```tsx
{isCreditError && (
  <p className="text-sm text-red-600 dark:text-red-400">
    Não foi possível carregar o saldo de créditos.
  </p>
)}
```

`onSubmit` deducts the credit **first**, before patient resolution/file uploads/OS creation — matching doctor-ortho's own ordering exactly:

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

  // ...unchanged: patient resolution, then file uploads, then mutate(...) to create the OS
}
```

(`user` is the existing `useAuth()` binding already destructured at the top of this component — non-null here since this page sits behind `ProtectedRoute`, hence the `!`.)

## D. Ordens de Serviço list page (`Centro/ServiceOrders/index.tsx`)

The "Créditos disponíveis" box currently lives inside `{selectedBranchId && (...)}`, reading `selectedBranch.creditBalance`. Move it out of that conditional entirely — the account balance doesn't depend on which branch (if any) is selected — and source it from the same `useUserCreditQuery`:

```tsx
const { user } = useAuth()
const { data: userCredit } = useUserCreditQuery(user?.uid)
```

Render it once, near the top of the page (directly under the `<h1>`, before the branch selector), always visible regardless of `selectedBranchId`:

```tsx
{userCredit && (
  <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
    Créditos disponíveis: <strong>{userCredit.creditAmount ?? 0}</strong>
  </div>
)}
```

The `{selectedBranchId && (...)}` block's own header row keeps just the "+ Nova Ordem de Serviço" link (no longer paired with the credit box there).

## E. `CLAUDE.md` updates

Module Overview item 1 currently reads:

> 1. A Documentation Center has N **branches**, each with its own independent credit pool (packs of 250/500 credits).

Replace with (branches lose the credit-pool framing entirely; credits move to the account level):

> 1. A Documentation Center has N **branches**. Credits are **not** per-branch — each Documentation Center *account* has one credit balance (the real, shared `credit_amount` field on the User model, the same one the main Doctor Ortho product already spends against for its own paid-report flow), and creating an OS from any of that account's branches costs 1 credit from that single balance. *(Until 2026-09-17 this was a hardcoded, always-100, never-decrementing client-side stub — `src/@types/Branch.ts`'s `creditBalance` field never reflected anything real. Resolves Open Decisions #3/#4.)*

Open Decisions #3 and #4 get resolved (strikethrough per this doc's existing convention for resolved items):

> 3. ~~Is there an existing credit ledger mechanism to reuse, or does this module need its own?~~ Resolved 2026-09-17. Reuses the real `credit_amount` field already on the shared User model and already spent against by doctor-ortho's own paid-report flow (`PATCH /users/:firebaseId` with the client-computed decremented value — no dedicated spend endpoint, no atomic server-side decrement, matching doctor-ortho's own accepted tradeoff exactly). See `src/shared/api/Users/useUserCreditQuery.ts` and `useUpdateUserCreditMutation.ts`.
> 4. ~~Credit pack purchases (250/500) — dedicated screen, or part of an existing billing area?~~ Resolved 2026-09-17: not needed in this module. Since credits are now the same account-level balance doctor-ortho already manages, buying more (if ever needed here) goes through doctor-ortho's own existing purchase flow, not a new screen in this app.

## Testing

- `useUserCreditQuery`: no standalone test file — matches this codebase's established precedent for thin fetch-wrapper hooks (`useOrthodontistsQuery`, `usePatientsQuery` have none either); exercised through its two page consumers' tests below.
- `useUpdateUserCreditMutation`: own test file, mirroring `useCreatePatientMutation.test.tsx`'s `renderHook` pattern — posts a `PATCH` with the flat `{ credit_amount }` body to the right URL, invalidates the right query key on success, rejects cleanly on failure.
- `Nova/index.test.tsx`: replace every place `fillRequiredFields`/individual tests relied on the branch stub's always-100-credits behavior with a mocked `GET /users/:firebaseId` response carrying a real `credit_amount`. Update the existing zero-credits test (`Sem créditos disponíveis nesta filial.` → `Você não possui créditos suficientes.`, and mock `credit_amount: 0` instead of relying on a stubbed branch). Add: submitting successfully calls `PATCH /users/:firebaseId` with `credit_amount` one less than the mocked starting value; a failed credit-deduction PATCH shows the new inline error and never calls the OS-creation endpoint; a failed credit-query load shows its own inline error and disables submit.
- `Centro/ServiceOrders/index.test.tsx`: mock `GET /users/:firebaseId` for the credit balance. Rewrite the two tests currently asserting `STUB_CREDIT_BALANCE` — the credit box should now render as soon as the page loads (not gated behind branch selection), and stay visible when a branch is selected.

## Non-goals

- No credit-purchase UI in this module — Documentation Centers already share the same account/backend as doctor-ortho, so buying more credits (if that's ever needed here) would go through whatever purchase flow doctor-ortho already has, not a new screen in this app. This resolves Open Decision #4 as "not needed here," not as "still open."
- No navbar display — per Talles's explicit choice, only the existing Ordens de Serviço page shows the balance.
- No change to how doctor-ortho itself spends credits, and no change to the `/all-service-orders`/`/service-orders` pages added to doctor-ortho in the prior sub-project.
- No retroactive handling for Service Orders created while the stub was live — this only changes behavior going forward.
