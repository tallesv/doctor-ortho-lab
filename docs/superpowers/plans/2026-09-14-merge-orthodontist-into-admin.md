# Merge Orthodontist into Admin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Collapse the `orthodontist` role into `admin` — every dentist-type user (`user_type: 'dentist'`) now resolves to the `admin` role and gets full, unrestricted admin access, instead of the scoped-to-their-own-orders `orthodontist` role that exists today.

**Architecture:** `orthodontist` is removed from the `Role` union entirely and from every place that branches on it — role resolution (`auth.tsx`), route guards (`ProtectedRoute`, `routes/index.tsx`), nav items (`paths.ts`), and the OS Detail page's ownership check and role-gated sections (`RealDetail/index.tsx`). The now-unreachable `/orto` page (`src/pages/Orto/Reports`) is deleted. No backend contract changes — `user_type: 'dentist'` keeps meaning "this is a dentist/orthodontist professional" everywhere else in the app (order creation, orthodontist search-select); only the app's internal permission role changes.

**Tech Stack:** React + TypeScript, React Router v7, Vitest + Testing Library, MSW.

**Spec:** `docs/superpowers/specs/2026-09-14-merge-orthodontist-into-admin-design.md`

## Global Constraints

- `'orthodontist'` must not remain anywhere in the `Role` type or in any code that branches on role — it's a removed value, not a deprecated-but-kept one.
- `admin: true` behavior is untouched — it still wins first, regardless of `user_type`.
- No changes to `user_type: 'dentist'` usage outside the permission-role system (order creation, `useOrthodontistsQuery`, `CadastrarOrtodontistaPage`).
- Every task ends with the full test suite, lint, and build all green before committing.

---

### Task 1: Role type and role resolution

**Files:**
- Modify: `src/@types/Role.ts`
- Modify: `src/hooks/auth.tsx:27-32`
- Modify: `src/hooks/auth.test.tsx` (three `user_type: 'dentist'` cases)
- Modify: `src/shared/api/Users/useUsersQuery.test.tsx:29` (unrelated dead-code literal, must be fixed for `tsc` to pass once `Role` loses `'orthodontist'`)

**Interfaces:**
- Produces: `Role = 'documentation_center' | 'admin'` — every later task's role checks use only these two values. `mapUserRecordToRole` now returns `'admin'` for `user_type: 'dentist'`.

- [ ] **Step 1: Update the failing tests in `src/hooks/auth.test.tsx`**

Change (around line 92):

```ts
  it('maps user_type dentist to the orthodontist role', async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ user_type: 'dentist', admin: false }))
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)({ uid: '1' })
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() => expect(screen.getByText('user:orthodontist')).toBeInTheDocument())
  })
```

to:

```ts
  it('maps user_type dentist to the admin role', async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ user_type: 'dentist', admin: false }))
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)({ uid: '1' })
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() => expect(screen.getByText('user:admin')).toBeInTheDocument())
  })
```

Then, in the test `'ignores a stale role lookup if a newer auth-state change already resolved'` (around lines 183-219), change both `user:orthodontist` assertions to `user:admin`:

```ts
    await waitFor(() => expect(screen.getByText('user:orthodontist')).toBeInTheDocument())

    // Now let the first (stale) fetch resolve — it must not overwrite the
    // second invocation's already-settled state.
    await act(async () => {
      resolveFirstFetch(jsonResponse({ user_type: 'documentation_center', admin: false }))
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(screen.getByText('user:orthodontist')).toBeInTheDocument()
```

to:

```ts
    await waitFor(() => expect(screen.getByText('user:admin')).toBeInTheDocument())

    // Now let the first (stale) fetch resolve — it must not overwrite the
    // second invocation's already-settled state.
    await act(async () => {
      resolveFirstFetch(jsonResponse({ user_type: 'documentation_center', admin: false }))
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(screen.getByText('user:admin')).toBeInTheDocument()
```

The rest of that test (the `firstFetch`/`resolveFirstFetch`/`authCallback` setup above it) is unchanged — only the two assertion lines and the earlier test's name/assertion change.

- [ ] **Step 2: Run the auth tests to verify they fail**

Run: `npx vitest run src/hooks/auth.test.tsx`
Expected: FAIL — `mapUserRecordToRole` still returns `'orthodontist'` for `user_type: 'dentist'`, so `screen.getByText('user:admin')` won't find it (and vice versa for the still-passing-but-now-wrong `orthodontist` assertions you just changed).

- [ ] **Step 3: Update `Role` type**

In `src/@types/Role.ts`, change:

```ts
export type Role = 'documentation_center' | 'orthodontist' | 'admin'
```

to:

```ts
export type Role = 'documentation_center' | 'admin'
```

- [ ] **Step 4: Update `mapUserRecordToRole`**

In `src/hooks/auth.tsx`, change:

```ts
function mapUserRecordToRole(userRecord: { user_type: string; admin: boolean }): Role | null {
  if (userRecord.admin === true) return 'admin'
  if (userRecord.user_type === 'documentation_center') return 'documentation_center'
  if (userRecord.user_type === 'dentist') return 'orthodontist'
  return null
}
```

to:

```ts
function mapUserRecordToRole(userRecord: { user_type: string; admin: boolean }): Role | null {
  if (userRecord.admin === true) return 'admin'
  if (userRecord.user_type === 'documentation_center') return 'documentation_center'
  if (userRecord.user_type === 'dentist') return 'admin'
  return null
}
```

The comment above this function (lines 23-26, about the main app's broader `user_type` enum) needs no change — it's still accurate.

- [ ] **Step 5: Run the auth tests to verify they pass**

Run: `npx vitest run src/hooks/auth.test.tsx`
Expected: PASS (all tests, including the two you edited)

- [ ] **Step 6: Fix the now-broken build in `useUsersQuery.test.tsx`**

Run: `npx tsc -b` — expect a type error at `src/shared/api/Users/useUsersQuery.test.tsx:29`, since it has `role: 'orthodontist'` typed against the now-trimmed `Role` union (this is on the already-dead `User` type — see CLAUDE.md Module Overview item 2 — nothing consumes this hook from any page; the fix is purely to keep the literal valid).

In `src/shared/api/Users/useUsersQuery.test.tsx`, change:

```ts
{ id: '1', email: 'a@b.com', cpf: '123', dateOfBirth: '2000-01-01', role: 'orthodontist', createdAt: 'x' },
```

to:

```ts
{ id: '1', email: 'a@b.com', cpf: '123', dateOfBirth: '2000-01-01', role: 'admin', createdAt: 'x' },
```

- [ ] **Step 7: Verify the build and full test suite pass**

Run: `npx tsc -b && npx vitest run`
Expected: `tsc -b` succeeds with no errors; some other test files will still fail at this point (routes, ProtectedRoute, paths, RealDetail, Orto — all touched in later tasks). Confirm specifically that `src/hooks/auth.test.tsx` and `src/shared/api/Users/useUsersQuery.test.tsx` pass, and that no *new* failures appear beyond the ones already expected from later tasks (compare against a first `npx vitest run` baseline if unsure which failures are pre-existing).

- [ ] **Step 8: Commit**

```bash
git add src/@types/Role.ts src/hooks/auth.tsx src/hooks/auth.test.tsx src/shared/api/Users/useUsersQuery.test.tsx
git commit -m "feat: merge orthodontist role into admin in role resolution"
```

---

### Task 2: ProtectedRoute home path

**Files:**
- Modify: `src/routes/ProtectedRoute.tsx:21-26`
- Modify: `src/routes/ProtectedRoute.test.tsx`

**Interfaces:**
- Consumes: `Role = 'documentation_center' | 'admin'` (Task 1).
- Produces: `ROLE_HOME_PATH: Record<Role, string>` with only `documentation_center` and `admin` entries — `src/routes/index.tsx` (Task 3) reads this.

- [ ] **Step 1: Update the failing test in `src/routes/ProtectedRoute.test.tsx`**

Change the test `"redirects to the user's home when authenticated with the wrong role"` (lines 47-57) from:

```ts
it("redirects to the user's home when authenticated with the wrong role", () => {
  mockedUseAuth.mockReturnValue({
    user: { uid: '1' } as never,
    role: 'orthodontist',
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
  renderProtected(['admin'])
  expect(screen.getByText('Orto home')).toBeInTheDocument()
})
```

to:

```ts
it("redirects to the user's home when authenticated with the wrong role", () => {
  mockedUseAuth.mockReturnValue({
    user: { uid: '1' } as never,
    role: 'documentation_center',
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
  renderProtected(['admin'])
  expect(screen.getByText('Centro home')).toBeInTheDocument()
})
```

Also remove the now-unused `<Route path="/orto" element={<div>Orto home</div>} />` line from the `renderProtected` helper (around line 23) — the `/centro` stub route it sits next to already covers the "Centro home" text this test now expects.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/routes/ProtectedRoute.test.tsx`
Expected: FAIL — `ROLE_HOME_PATH.documentation_center` still resolves and redirects there today, so this specific assertion should actually already pass by coincidence... verify by running it; if it unexpectedly passes, proceed to Step 3 anyway since the type-level change is still required (this file will fail to compile once Task 1's `Role` type change and this file's own `role: 'orthodontist'` removal are both considered — confirm with `tsc -b` if `vitest run` doesn't show a clear red).

- [ ] **Step 3: Update `ROLE_HOME_PATH`**

In `src/routes/ProtectedRoute.tsx`, change:

```ts
export const ROLE_HOME_PATH: Record<Role, string> = {
  documentation_center: '/centro',
  orthodontist: '/orto',
  admin: '/admin',
}
```

to:

```ts
export const ROLE_HOME_PATH: Record<Role, string> = {
  documentation_center: '/centro',
  admin: '/admin',
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/routes/ProtectedRoute.test.tsx`
Expected: PASS (all 4 tests)

- [ ] **Step 5: Commit**

```bash
git add src/routes/ProtectedRoute.tsx src/routes/ProtectedRoute.test.tsx
git commit -m "feat: drop orthodontist home path from ProtectedRoute"
```

---

### Task 3: Remove /orto routes

**Files:**
- Modify: `src/routes/index.tsx`
- Modify: `src/routes/index.test.tsx`

**Interfaces:**
- Consumes: `ROLE_HOME_PATH` (Task 2), `Role` (Task 1).

- [ ] **Step 1: Update `src/routes/index.test.tsx`**

Delete the test `"redirects an orthodontist away from an admin route to their own home"` (lines 82-86):

```ts
it("redirects an orthodontist away from an admin route to their own home", () => {
  mockAuth('orthodontist')
  renderAt('/admin')
  expect(screen.getByRole('heading', { name: 'Meus Relatórios' })).toBeInTheDocument()
})
```

Delete the test `"renders the real OS detail page at /orto/:id for an orthodontist"` (lines 120-164) in full — it becomes a near-duplicate of the existing `"renders the OS detail page at /admin/relatorios/:id for an admin"` test (lines 166-207, unchanged) once dentist-type users land on `/admin/relatorios/:id` instead of `/orto/:id`.

- [ ] **Step 2: Run the routes tests to verify the remaining ones still pass and the deleted ones are gone**

Run: `npx vitest run src/routes/index.test.tsx`
Expected: the two deleted tests no longer appear in output; remaining tests currently PASS (route removal hasn't happened yet, so this just confirms the test file itself is valid).

- [ ] **Step 3: Remove the orthodontist route block and its import from `src/routes/index.tsx`**

Remove this whole block:

```tsx
      <Route element={<ProtectedRoute allowedRoles={['orthodontist']} />}>
        <Route element={<DefaultLayout />}>
          <Route path="/orto" element={<OrtoReportsPage />} />
          <Route path="/orto/:id" element={<RealServiceOrderDetailPage />} />
        </Route>
      </Route>
```

And remove the now-unused import:

```tsx
import OrtoReportsPage from '@/pages/Orto/Reports'
```

- [ ] **Step 4: Run the full test suite to verify nothing else broke**

Run: `npx vitest run src/routes/index.test.tsx`
Expected: PASS. Note `OrtoReportsPage`'s own test file (`src/pages/Orto/Reports/index.test.tsx`) still exists and still passes at this point — it's deleted in Task 5, not here.

- [ ] **Step 5: Commit**

```bash
git add src/routes/index.tsx src/routes/index.test.tsx
git commit -m "feat: remove /orto routes now that dentists resolve to admin"
```

---

### Task 4: Nav items

**Files:**
- Modify: `src/layout/paths.ts`
- Modify: `src/layout/getAccessiblePaths.test.ts`

**Interfaces:**
- Consumes: `Role` (Task 1).

- [ ] **Step 1: Update `src/layout/getAccessiblePaths.test.ts`**

Remove the test `'returns only items accessible to the orthodontist role'` (lines 15-18):

```ts
it('returns only items accessible to the orthodontist role', () => {
  const items = getAccessiblePaths('orthodontist')
  expect(items.map((item) => item.label)).toEqual(['Meus Relatórios'])
})
```

(This is a full removal, not a rewrite — `'orthodontist'` is no longer a valid `Role` value to pass in at all, and the admin role's nav items are already covered by the existing `'returns only items accessible to the admin role'` test added in an earlier session.)

- [ ] **Step 2: Run the test to verify the file still compiles and passes**

Run: `npx vitest run src/layout/getAccessiblePaths.test.ts`
Expected: PASS (3 remaining tests: documentation_center, admin, null)

- [ ] **Step 3: Remove the 'Meus Relatórios' nav item from `src/layout/paths.ts`**

Remove this line from `NAV_ITEMS`:

```ts
  { label: 'Meus Relatórios', path: '/orto', icon: FileText, roles: ['orthodontist'] },
```

`FileText` stays imported — it's still used by the `'Ordens de Serviço'` nav item.

- [ ] **Step 4: Run the layout tests to verify everything passes**

Run: `npx vitest run src/layout`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/layout/paths.ts src/layout/getAccessiblePaths.test.ts
git commit -m "feat: remove Meus Relatórios nav item"
```

---

### Task 5: Delete the Orto Reports page

**Files:**
- Delete: `src/pages/Orto/Reports/index.tsx`
- Delete: `src/pages/Orto/Reports/index.test.tsx`

**Interfaces:**
- None — this page has no remaining consumers after Task 3 removed its only route.

- [ ] **Step 1: Confirm nothing still imports the page**

Run: `grep -rn "pages/Orto" src --include="*.tsx" --include="*.ts"`
Expected: no output (Task 3 already removed the only import, in `src/routes/index.tsx`).

- [ ] **Step 2: Delete the directory**

```bash
rm -rf src/pages/Orto
```

- [ ] **Step 3: Run the full test suite and build to verify nothing references the deleted files**

Run: `npx vitest run && npx tsc -b`
Expected: PASS / no errors.

- [ ] **Step 4: Commit**

```bash
git add -A src/pages/Orto
git commit -m "feat: delete unreachable Orto Reports page"
```

---

### Task 6: OS Detail page — remove ownership check, collapse role branches

**Files:**
- Modify: `src/pages/ServiceOrders/RealDetail/index.tsx`
- Modify: `src/pages/ServiceOrders/RealDetail/index.test.tsx`

**Interfaces:**
- Consumes: `Role` (Task 1). No change to `RealServiceOrderDetailPage`'s own exported shape — it's a route element with no props.

- [ ] **Step 1: Update `src/pages/ServiceOrders/RealDetail/index.test.tsx` — repurpose the ownership-forbidden test**

Change the test `'shows the error message instead of the data when a different orthodontist tries to view the order'` (around lines 168-181) from:

```ts
it('shows the error message instead of the data when a different orthodontist tries to view the order', async () => {
  mockedUseAuth.mockReturnValue({
    user: { uid: 'firebase_some_other_orthodontist' } as never,
    role: 'orthodontist',
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
  renderDetail('3')

  expect(
    await screen.findByText('Não foi possível carregar a ordem de serviço.'),
  ).toBeInTheDocument()
  expect(screen.queryByRole('heading')).not.toBeInTheDocument()
})
```

to:

```ts
it('shows the data for a dentist-mapped admin viewing an order that is not their own', async () => {
  mockedUseAuth.mockReturnValue({
    user: { uid: 'firebase_some_other_orthodontist' } as never,
    role: 'admin',
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
  renderDetail('3')

  expect(
    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' }),
  ).toBeInTheDocument()
})
```

This proves the ownership restriction is gone: `RAW_SERVICE_ORDER.orthodontist.firebase_id` is `'firebase_123456'`, but the signed-in user here (`'firebase_some_other_orthodontist'`) is a different id — under the old behavior this would have been forbidden; now it must succeed.

- [ ] **Step 2: Delete the now-duplicate test `'shows the data when the signed-in orthodontist views their own order'`**

Remove this test (around lines 184-197):

```ts
it('shows the data when the signed-in orthodontist views their own order', async () => {
  mockedUseAuth.mockReturnValue({
    user: { uid: 'firebase_123456' } as never,
    role: 'orthodontist',
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
  renderDetail('3')

  expect(
    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' }),
  ).toBeInTheDocument()
})
```

It's now an exact duplicate of the still-existing `'shows the editable report and images upload sections for admin'` test's setup (both are `role: 'admin'` viewing order `'3'`), just checking a different assertion — the repurposed test from Step 1 already proves the heading renders under `role: 'admin'`.

- [ ] **Step 3: Delete the now-duplicate test `'shows the editable report and images upload sections for the orthodontist who owns the order'`**

Remove this test (the last test in the file, after the `documentation_center` read-only test):

```ts
it('shows the editable report and images upload sections for the orthodontist who owns the order', async () => {
  mockedUseAuth.mockReturnValue({
    user: { uid: 'firebase_123456' } as never,
    role: 'orthodontist',
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
  renderDetail('3')

  expect(
    await screen.findByRole('heading', { name: 'Relatório de Programação' }),
  ).toBeInTheDocument()
  expect(screen.getByLabelText('Relatório do Sumário')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Imagens' })).toBeInTheDocument()
  expect(screen.getByLabelText('Imagem 01')).toBeInTheDocument()
})
```

This is now an exact duplicate of `'shows the editable report and images upload sections for admin'` (same `role: 'admin'` behavior, identical assertions).

- [ ] **Step 4: Run the test file to verify it fails**

Run: `npx vitest run src/pages/ServiceOrders/RealDetail/index.test.tsx`
Expected: FAIL — the repurposed test from Step 1 currently gets the "Não foi possível carregar..." error text instead of the heading, since the ownership check in `index.tsx` still treats `role === 'orthodontist'`-shaped logic... note `role` is now `'admin'` in this test, and the current `forbidden` check only ever fires for `role === 'orthodontist'`, so this specific test might actually pass already. Confirm by running it; if the repurposed test passes but the file still fails to typecheck (unused `role === 'orthodontist'` no longer valid), proceed to Step 5 regardless — the code change is still required per the spec (removing dead ownership logic and collapsing the role branches), not optional cleanup.

- [ ] **Step 5: Update `src/pages/ServiceOrders/RealDetail/index.tsx`**

Change:

```tsx
export default function RealServiceOrderDetailPage() {
  const { id = '' } = useParams()
  const { role, user } = useAuth()
  const { data: os, isLoading, isError } = realServiceOrdersByBranchHooks.useGet(id)

  if (isLoading) {
    return <p className="text-sm text-gray-500 dark:text-gray-400">Carregando...</p>
  }

  // The backend does no server-side auth — every endpoint trusts the client
  // (see CLAUDE.md's "Auth & Roles" section). This is a frontend-only
  // convenience check, not a real security boundary: it stops an
  // orthodontist from viewing another orthodontist's order by editing the
  // URL, but a determined client could still call the API directly.
  const forbidden = Boolean(os) && role === 'orthodontist' && os!.orthodontist.firebaseId !== user?.uid

  if (isError || !os || forbidden) {
    return (
      <p className="text-sm text-red-600 dark:text-red-400">
        Não foi possível carregar a ordem de serviço.
      </p>
    )
  }
```

to:

```tsx
export default function RealServiceOrderDetailPage() {
  const { id = '' } = useParams()
  const { role } = useAuth()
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
```

Then change the two role-branching conditionals near the bottom of the file:

```tsx
      {role === 'admin' || role === 'orthodontist' ? (
        <EditableReportSection os={os} />
      ) : (
        <ReportSection os={os} />
      )}

      {role === 'admin' || role === 'orthodontist' ? (
        <ImagesSection os={os} />
      ) : (
        <ReadOnlyImagesSection os={os} />
      )}
```

to:

```tsx
      {role === 'admin' ? <EditableReportSection os={os} /> : <ReportSection os={os} />}

      {role === 'admin' ? <ImagesSection os={os} /> : <ReadOnlyImagesSection os={os} />}
```

- [ ] **Step 6: Run the test file to verify it passes**

Run: `npx vitest run src/pages/ServiceOrders/RealDetail/index.test.tsx`
Expected: PASS (test count should be 3 fewer than before this task: one repurposed, two deleted — verify the count matches what you removed in Steps 1-3)

- [ ] **Step 7: Commit**

```bash
git add src/pages/ServiceOrders/RealDetail/index.tsx src/pages/ServiceOrders/RealDetail/index.test.tsx
git commit -m "feat: remove OS Detail ownership check now that admin covers orthodontists"
```

---

### Task 7: CLAUDE.md documentation and final verification

**Files:**
- Modify: `CLAUDE.md`

**Interfaces:**
- None — documentation only.

- [ ] **Step 1: Update the "Auth & Roles" section**

Find (around line 98):

```
Confirmed: Documentation Center is a top-level `user_type` value on the existing `User` model (`user_type: 'documentation_center'`), alongside the main app's other clinic-side types (`dentist | manager | medic | staff | auxiliar | aluno`). Orthodontist maps to `user_type: 'dentist'`. Admin is a separate, manually-set boolean (`admin: true`) on the user record, independent of `user_type`, and always takes priority when set. Role is resolved via `GET /users/:firebaseId` (see `src/hooks/auth.tsx`'s `mapUserRecordToRole`) — not a Firebase ID token custom claim; the backend does not set one.
```

Replace with:

```
Confirmed: Documentation Center is a top-level `user_type` value on the existing `User` model (`user_type: 'documentation_center'`), alongside the main app's other clinic-side types (`dentist | manager | medic | staff | auxiliar | aluno`). Admin is a separate, manually-set boolean (`admin: true`) on the user record, independent of `user_type`, and always takes priority when set. Role is resolved via `GET /users/:firebaseId` (see `src/hooks/auth.tsx`'s `mapUserRecordToRole`) — not a Firebase ID token custom claim; the backend does not set one.

**Orthodontist/Admin merge (2026-09-14):** `user_type: 'dentist'` now maps directly to the `admin` role (`mapUserRecordToRole` returns `'admin'` for it), not a separate `orthodontist` role — this app's `Role` type only has `'documentation_center' | 'admin'`. This is a deliberate product decision (every orthodontist gets full admin access — every Service Order across every center, not just their own), not a backend contract change: `user_type: 'dentist'` still means the same thing everywhere else (order creation, `useOrthodontistsQuery`'s search-select filter). See `docs/superpowers/specs/2026-09-14-merge-orthodontist-into-admin-design.md`.
```

- [ ] **Step 2: Update the Routing Groups table**

Find (around line 106-109):

```
| Group | Layout | Guard |
|-------|--------|-------|
| `/login`, `/sign-up` | LoginLayout | Public |
| `/centro/*` (Overview, Service Orders, Cadastrar Ortodontista, Branches) | DefaultLayout | Documentation Center role |
| `/orto/*` (Meus Relatórios) | DefaultLayout | Orthodontist role |
| `/admin/*` (Fila de Solicitações, Centros de Documentação, Cadastrar Ortodontista, Reports) | DefaultLayout | Admin role |
```

Replace with:

```
| Group | Layout | Guard |
|-------|--------|-------|
| `/login`, `/sign-up` | LoginLayout | Public |
| `/centro/*` (Overview, Service Orders, Cadastrar Ortodontista, Branches) | DefaultLayout | Documentation Center role |
| `/admin/*` (Fila de Solicitações, Centros de Documentação, Cadastrar Ortodontista, Reports) | DefaultLayout | Admin role (includes dentist-type/orthodontist users — see "Auth & Roles") |
```

- [ ] **Step 3: Update Module Overview's role list**

Find (around line 15):

```
Three roles interact with this module: **Documentation Center**, **Orthodontist**, **Admin**.
```

Replace with:

```
Two roles interact with this module: **Documentation Center** and **Admin** (orthodontist/dentist-type users resolve to Admin — see "Auth & Roles").
```

- [ ] **Step 3b: Update Module Overview item 4**

Find (around line 12), the sentence:

```
Files are **not immediately visible to the orthodontist**. The Dr. Orto admin team downloads the files, analyzes them, generates a PDF report, and makes it available in the orthodontist's "Reports" tab.
```

Replace with:

```
Files are **not immediately visible to the orthodontist**. The Dr. Orto admin team downloads the files, analyzes them, generates a PDF report, and makes it available on the Admin queue/OS Detail pages the orthodontist now also has access to (see "Auth & Roles") — there is no longer a separate orthodontist-only "Reports" page.
```

Later in the same item's parenthetical, find:

```
Given that, the OS Detail page's read-only "attached files" links, present for all three roles per the Service Order Flow section below, stay visible to the orthodontist too — they're re-downloading their own submission, not gaining access to someone else's.
```

Replace with:

```
Given that, the OS Detail page's read-only "attached files" links, present for both roles per the Service Order Flow section below, stay visible to the orthodontist too — they're re-downloading their own submission, not gaining access to someone else's.
```

- [ ] **Step 4: Update Module Overview item 5's role list and access-control description**

Find (around line 13), the phrase:

```
shown on the OS Detail page (`RealServiceOrderDetailPage`, now shared by all three roles — Centro, Orthodontist, and Admin) rather than omitted from the UI.
```

Replace with:

```
shown on the OS Detail page (`RealServiceOrderDetailPage`, now shared by both roles — Centro and Admin, the latter including every orthodontist/dentist-type user — see "Auth & Roles") rather than omitted from the UI.
```

Then, later in the same bullet, find:

```
Access control there is uneven: the page's ownership check only fires for the `orthodontist` role (confirming the order belongs to the signed-in orthodontist); a `documentation_center` user hits no equivalent check and can view another Center's order by editing the URL; and for `admin` the check is a no-op by design (the check only ever restricted the `orthodontist` role), so admin sees every order, same as it always did on the old mocked queue.
```

Replace with:

```
Access control there is uneven: neither `admin` nor `documentation_center` has any ownership check, so either can view any order by editing the URL — the orthodontist-specific ownership check that used to restrict this was removed once orthodontists became admins (docs/superpowers/specs/2026-09-14-merge-orthodontist-into-admin-design.md).
```

- [ ] **Step 4b: Update the "Server-driven tables" CRUD pattern note**

Find (around line 148):

```
**Current state:** no backend endpoint accepts pagination query params yet, so all four tables in the app (Admin's queue, Centro's OS list and Branches list, Orto's Reports) paginate entirely client-side via the shared `Table` component (`src/components/Table.tsx`, `pageSize` prop, default 10) — a deliberate interim step, to be swapped for server-driven pagination (at least for the two tables named above) once that backend support exists.
```

Replace with:

```
**Current state:** no backend endpoint accepts pagination query params yet, so all three tables in the app (Admin's queue, Centro's OS list and Branches list) paginate entirely client-side via the shared `Table` component (`src/components/Table.tsx`, `pageSize` prop, default 10) — a deliberate interim step, to be swapped for server-driven pagination (at least for the two tables named above) once that backend support exists.
```

- [ ] **Step 4c: Update the Service Order Flow status paragraph**

Find (around line 154), the sentence:

```
**Status: fully real for all three roles (Service Orders backend migration, complete):** Centro's, the Orthodontist's, and Admin's list/detail pages all read real backend data (`src/shared/api/RealServiceOrders/`, `src/pages/ServiceOrders/RealDetail/`) — there is no more mocked `ServiceOrder` queue or detail page anywhere in the app.
```

Replace with:

```
**Status: fully real for both roles (Service Orders backend migration, complete):** Centro's and Admin's list/detail pages all read real backend data (`src/shared/api/RealServiceOrders/`, `src/pages/ServiceOrders/RealDetail/`) — there is no more mocked `ServiceOrder` queue or detail page anywhere in the app.
```

Later in the same paragraph, find:

```
and OS Detail now has a "Relatório de Programação" section for every role: Admin and the Orthodontist can each independently send or replace two report files on their own orders
```

Replace with:

```
and OS Detail now has a "Relatório de Programação" section for every role: Admin (which every orthodontist/dentist-type user now resolves to) can send or replace two report files on any order
```

- [ ] **Step 5: Update the Service Order Flow section's role-specific OS Detail description**

Find (around line 168):

```
**OS Detail (its own page, per the existing pattern)** — all three roles now mount the same `src/pages/ServiceOrders/RealDetail/index.tsx` against real data: Centro (`/centro/ordens-de-servico/:id`), Orthodontist (`/orto/:id`), and Admin (`/admin/relatorios/:id`). Same title/subtitle format across all three, a "Dados da requisição" section (nome do paciente, idade, dentição, opinion, sent date, status via `getRealStatusLabel`, attached exam-file links) for all three roles, plus a "Relatório de Programação" section (content differs by role — see below):
```

Replace with:

```
**OS Detail (its own page, per the existing pattern)** — both roles mount the same `src/pages/ServiceOrders/RealDetail/index.tsx` against real data: Centro (`/centro/ordens-de-servico/:id`) and Admin (`/admin/relatorios/:id`, also used by dentist-type users since the 2026-09-14 orthodontist/admin merge). Same title/subtitle format for both, a "Dados da requisição" section (nome do paciente, idade, dentição, opinion, sent date, status via `getRealStatusLabel`, attached exam-file links) for both roles, plus a "Relatório de Programação" section (content differs by role — see below):
```

Find (around line 171):

```
- Section "Relatório de Programação": on Admin's and the Orthodontist's view (`EditableReportSection`, `src/pages/ServiceOrders/RealDetail/EditableReportSection.tsx`, composed of two `EditableFileSlot`s), each of the two reports — "Relatório do Sumário" and "Alternativa do Plano de Tratamento" — can be sent or replaced independently (never a combined submit): a file uploads to Firebase Storage at `service-orders/{branchId}/{serviceOrderId}/reports/{uuid}-{filename}`, then its URL is persisted onto the service order via `PATCH /service_orders/:id`; replacing an already-sent report deletes the old Storage file afterward (best-effort). Sending the second report also sets `status: 'answered'`. Centro sees a read-only `ReportSection` instead — always rendered, showing a "Ver arquivo" link per sent report or "Aguardando envio" for ones not yet sent.
- Section "Imagens": on Admin's and the Orthodontist's view (`ImagesSection`, `src/pages/ServiceOrders/RealDetail/ImagesSection.tsx`, composed of `EditableFileSlot`s — the same generic file-slot component `EditableReportSection` uses), each of the three images ("Imagem 01" = `image1`, "Imagem 02" = `image2`, "Imagem 03" = `image3`, `accept="image/*"`) can be sent or replaced independently: a file uploads to Firebase Storage at `service-orders/{branchId}/{serviceOrderId}/images/{uuid}-{filename}`, then its URL is persisted onto the service order via `PATCH /service_orders/:id`; replacing an already-sent image deletes the old Storage file afterward (best-effort) — same pattern as reports, but uploading an image never changes `status`. Centro sees a read-only `ReadOnlyImagesSection` instead — always rendered, showing a "Ver arquivo" link per sent image or "Aguardando envio" for ones not yet sent.
```

Replace with:

```
- Section "Relatório de Programação": on Admin's view (`EditableReportSection`, `src/pages/ServiceOrders/RealDetail/EditableReportSection.tsx`, composed of two `EditableFileSlot`s), each of the two reports — "Relatório do Sumário" and "Alternativa do Plano de Tratamento" — can be sent or replaced independently (never a combined submit): a file uploads to Firebase Storage at `service-orders/{branchId}/{serviceOrderId}/reports/{uuid}-{filename}`, then its URL is persisted onto the service order via `PATCH /service_orders/:id`; replacing an already-sent report deletes the old Storage file afterward (best-effort). Sending the second report also sets `status: 'answered'`. Centro sees a read-only `ReportSection` instead — always rendered, showing a "Ver arquivo" link per sent report or "Aguardando envio" for ones not yet sent.
- Section "Imagens": on Admin's view (`ImagesSection`, `src/pages/ServiceOrders/RealDetail/ImagesSection.tsx`, composed of `EditableFileSlot`s — the same generic file-slot component `EditableReportSection` uses), each of the three images ("Imagem 01" = `image1`, "Imagem 02" = `image2`, "Imagem 03" = `image3`, `accept="image/*"`) can be sent or replaced independently: a file uploads to Firebase Storage at `service-orders/{branchId}/{serviceOrderId}/images/{uuid}-{filename}`, then its URL is persisted onto the service order via `PATCH /service_orders/:id`; replacing an already-sent image deletes the old Storage file afterward (best-effort) — same pattern as reports, but uploading an image never changes `status`. Centro sees a read-only `ReadOnlyImagesSection` instead — always rendered, showing a "Ver arquivo" link per sent image or "Aguardando envio" for ones not yet sent.
```

- [ ] **Step 6: Update Open Decision #8**

Find (around line 183), the parenthetical:

```
(the frontend's ownership check, added during an earlier sub-project, only covers the orthodontist role — see "Auth & Roles"/RealServiceOrderDetailPage)
```

Replace with:

```
(a frontend ownership check used to cover the orthodontist role here, but it was removed once orthodontists merged into the admin role on 2026-09-14 — see "Auth & Roles"/RealServiceOrderDetailPage)
```

- [ ] **Step 7: Run the full verification suite**

Run: `npx vitest run && npm run lint && npm run build`
Expected: all tests pass, lint is clean (zero warnings), build succeeds.

- [ ] **Step 8: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: update CLAUDE.md for the orthodontist/admin role merge"
```

- [ ] **Step 9: Push**

```bash
git push
```
