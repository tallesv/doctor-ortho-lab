# Merge Orthodontist into Admin — Design

## Context

Today the app resolves three distinct roles from `GET /users/:firebaseId` (see `src/hooks/auth.tsx`'s `mapUserRecordToRole`, confirmed against the real backend):

```ts
function mapUserRecordToRole(userRecord: { user_type: string; admin: boolean }): Role | null {
  if (userRecord.admin === true) return 'admin'
  if (userRecord.user_type === 'documentation_center') return 'documentation_center'
  if (userRecord.user_type === 'dentist') return 'orthodontist'
  return null
}
```

`orthodontist` (`user_type: 'dentist'`) and `admin` (`admin: true`) are independent today: an orthodontist only sees their own Service Orders (`/orto`, ownership-checked), while an admin sees every order across every center (`/admin`, unrestricted) plus center/orthodontist management pages. Product decision: these should collapse into one permission level — every orthodontist should have full admin-level access, not just their own orders. This is a decision about the product's permission model, not a backend contract change (`user_type: 'dentist'` keeps meaning "this is a dentist/orthodontist professional" — that's unchanged and still used elsewhere, e.g. `useOrthodontistsQuery`'s search-select filter in Centro's New Service Order form).

Confirmed direction (see brainstorming Q&A): orthodontists gain admin powers, not the reverse. The full admin route set (Fila de Solicitações, Centros de Documentação, Cadastrar Ortodontista) replaces the orthodontist-only "Meus Relatórios" page, since Fila de Solicitações is already a superset (it shows every order, including the orthodontist's own). The existing `admin: true` boolean path is unaffected — non-dentist Dr Orto staff keep working exactly as they do today.

## A. Role resolution

`src/@types/Role.ts` drops `'orthodontist'` from the union:

```ts
export type Role = 'documentation_center' | 'admin'
```

It becomes a role value the app can never produce again — not deprecated-but-kept, removed. `src/hooks/auth.tsx`'s `mapUserRecordToRole` changes its third branch:

```ts
if (userRecord.user_type === 'dentist') return 'admin'
```

The full function:

```ts
function mapUserRecordToRole(userRecord: { user_type: string; admin: boolean }): Role | null {
  if (userRecord.admin === true) return 'admin'
  if (userRecord.user_type === 'documentation_center') return 'documentation_center'
  if (userRecord.user_type === 'dentist') return 'admin'
  return null
}
```

No other logic in `mapUserRecordToRole` changes — `admin: true` is still checked first and still wins regardless of `user_type`, matching today's precedence.

## B. Routing and navigation

- `src/routes/ProtectedRoute.tsx`'s `ROLE_HOME_PATH` drops its `orthodontist: '/orto'` entry, leaving:
  ```ts
  export const ROLE_HOME_PATH: Record<Role, string> = {
    documentation_center: '/centro',
    admin: '/admin',
  }
  ```
- `src/routes/index.tsx` deletes the entire orthodontist `<ProtectedRoute allowedRoles={['orthodontist']}>` block (`/orto`, `/orto/:id`). A dentist-type user now authenticates straight into the existing admin routes (`/admin`, `/admin/centros-de-documentacao`, `/admin/ortodontistas`, `/admin/relatorios/:id`) — no new routes are added, since the admin route set already exists and already renders `RealServiceOrderDetailPage` at `/admin/relatorios/:id` for OS detail.
- `src/pages/Orto/` (the `Reports` page and its test) is deleted outright — its one consumer route is gone, and its data (the signed-in user's own orders) is already a subset of what Admin's Fila de Solicitações shows.
- `src/layout/paths.ts` drops the `'Meus Relatórios'` `NAV_ITEMS` entry (`roles: ['orthodontist']`). No new nav entry is needed for the merged role — a dentist-type user resolves to `'admin'` and automatically sees the existing three admin nav items (Fila de Solicitações, Centros de Documentação, Cadastrar Ortodontista) since `NAV_ITEMS` filtering is already role-driven (`getAccessiblePaths`).

## C. OS Detail page (`RealServiceOrderDetailPage`)

`src/pages/ServiceOrders/RealDetail/index.tsx` currently has an ownership guard scoped to the orthodontist role only:

```ts
const forbidden = Boolean(os) && role === 'orthodontist' && os!.orthodontist.firebaseId !== user?.uid
```

This is deleted entirely — admin never had this restriction, so once orthodontists resolve to `'admin'` they inherit admin's existing unrestricted access. The `isError || !os` check remains as the only failure path. The `user` value from `useAuth()` becomes unused in this file once the ownership check is gone and is removed from the destructure.

The two role-branching conditionals collapse from `role === 'admin' || role === 'orthodontist'` to `role === 'admin'`:

```tsx
{role === 'admin' ? <EditableReportSection os={os} /> : <ReportSection os={os} />}
{role === 'admin' ? <ImagesSection os={os} /> : <ReadOnlyImagesSection os={os} />}
```

## D. Documentation

CLAUDE.md currently treats Orthodontist as a distinct, third role throughout, not just in "Auth & Roles" — this needs a broader pass:

- **"Auth & Roles"**: the mapping description updates from `dentist → orthodontist` to `dentist → admin`, with a short note that this is a deliberate product decision (orthodontists are full admins) rather than a backend contract change, referencing this spec.
- **Module Overview**: "Three roles interact with this module: Documentation Center, Orthodontist, Admin" becomes two roles (Documentation Center, Admin), with a note that orthodontist accounts (`user_type: 'dentist'`) resolve to the Admin role.
- **Module Overview item 5** (patient data / access control): the description of the OS Detail page's ownership check (which "only fires for the orthodontist role") is rewritten to reflect that this check no longer exists at all — admin (including dentist-mapped admins) has always been, and remains, unrestricted.
- **Routing Groups table**: the `/orto/*` row is removed.
- **Service Order Flow section**: every "on Admin's and the Orthodontist's view" (and similar three-role phrasing) becomes "on Admin's view"; the OS Detail bullet listing `/orto/:id` as one of three role-specific paths drops that path, leaving Centro and Admin.
- **Open Decision #8**: its parenthetical about the frontend ownership check "only cover[ing] the orthodontist role" is updated to note that check no longer exists post-merge.

This is a documentation-only pass — no code behavior depends on CLAUDE.md's wording, but keeping it accurate matters since it's the project's authoritative reference (per its own instructions, "OVERRIDE any default behavior").

## E. Non-goals

- No backend contract changes — `user_type: 'dentist'` keeps its existing meaning and keeps being used for orthodontist identification (order creation, the New Service Order search-select, embedded `orthodontist` objects on Service Orders).
- No changes to `CadastrarOrtodontistaPage`, `useOrthodontistsQuery`, or Service Order creation — these identify dentist-type users as professionals attached to orders, a separate concept from the app's internal permission role.
- No UI/copy changes to the admin pages themselves (Fila de Solicitações, Centros de Documentação, Cadastrar Ortodontista) — dentist-type users simply gain access to the existing pages as-is.
- The `admin: true` boolean path is untouched.

## Testing

- **`src/hooks/auth.test.tsx`**: the existing `'maps user_type dentist to the orthodontist role'` test (and its two other `user_type: 'dentist'` cases) are updated to assert `role: 'admin'` instead.
- **`src/routes/ProtectedRoute.test.tsx`**: `"redirects to the user's home when authenticated with the wrong role"` switches its fixture from `role: 'orthodontist'` (expecting "Orto home") to `role: 'documentation_center'` (expecting "Centro home", already stubbed in the same test's route table) — still exercises the same wrong-role-redirect behavior with a role that still exists. The now-unused `<Route path="/orto" element={<div>Orto home</div>} />` stub is removed from `renderProtected`.
- **`src/routes/index.test.tsx`**: `"redirects an orthodontist away from an admin route to their own home"` is removed (the scenario it tests — a non-admin role bouncing off `/admin` — is already covered by the `documentation_center` case elsewhere in this file). `"renders the real OS detail page at /orto/:id for an orthodontist"` is rewritten to hit `/admin/relatorios/:id` with `mockAuth('admin', 'firebase_123456')` instead, keeping the same fixture and assertions since the page and its data are unchanged — only the route and role differ.
- **`src/layout/getAccessiblePaths.test.ts`**: the `'orthodontist'` test case is removed (no longer a valid `Role` value to pass in).
- **`src/pages/ServiceOrders/RealDetail/index.test.tsx`**: three existing orthodontist-role tests collapse into one. `"shows the error message instead of the data when a different orthodontist tries to view the order"` is repurposed to prove the opposite — a dentist-mapped admin (`role: 'admin'`, `user: 'firebase_some_other_orthodontist'`, i.e. not the order's own orthodontist) now successfully sees the order, demonstrating the ownership check is gone. `"shows the data when the signed-in orthodontist views their own order"` and `"shows the editable report and images upload sections for the orthodontist who owns the order"` are deleted outright — both become exact duplicates of the existing `"...for admin"` test once `role: 'orthodontist'` becomes `role: 'admin'`.
- **`src/pages/Orto/Reports/index.test.tsx`**: deleted along with the page.
- **`src/shared/api/Users/useUsersQuery.test.tsx`**: its one incidental `role: 'orthodontist'` literal (on the unrelated, already-dead `User` type) is changed to a value still valid under the trimmed `Role` union (e.g. `'admin'`) so the file keeps compiling.
