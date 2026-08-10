# Login Page — Design

## Context

`src/hooks/auth.tsx` already wires up Firebase email/password auth (`signIn`, `signOut`, `onAuthStateChanged`, role resolution from an ID token custom claim), and `ProtectedRoute`/`RootRedirect` already know how to route a signed-in user to their role's home page. The one missing piece is the page itself — `/login` still renders a bare `<Placeholder title="Entrar" />`, so there is currently no way to actually sign in through the UI. This spec builds that page.

Separately, the real backend does not set a `role` custom claim on the Firebase ID token yet (`auth.tsx`'s existing comment flags this as unconfirmed against the main app's role model — see CLAUDE.md's "Auth & Roles" open question). Rather than block the login flow on that backend work, every signed-in user is mocked as the Documentation Center role until a real claim exists. This also retires the `ProtectedRoute`-disabling hack that's been used as a local, non-committed workaround each session to preview role-gated pages.

## A. Role mock

In `src/hooks/auth.tsx`, the role-resolution fallback changes from `null` to `'documentation_center'`:

```ts
const tokenResult = await getIdTokenResult(firebaseUser)
// TEMPORARY: backend doesn't set a `role` claim yet (CLAUDE.md's Auth &
// Roles open question). Mock every signed-in user as Documentation Center
// until that's wired up.
setRole((tokenResult.claims.role as Role | undefined) ?? 'documentation_center')
```

Once the backend sets a real `role` claim, this fallback simply stops firing — no other code changes needed later; it becomes dead code to eventually delete.

## B. Login page UI

Mounted at `/login`, rendered inside the existing `LoginLayout` (which already renders the wordmark, so the page itself starts at the form):

- Title: **"Entrar"**; subtitle: **"Acesse sua conta Dr. Orto."**
- Fields, built with the existing `Input` component and validated with a Zod schema via React Hook Form (matching every other form in this codebase):
  - **E-mail** — `type="email"`, placeholder `nome@clinica.com.br`, required, must be a valid email format.
  - **Senha** — `type="password"`, placeholder `••••••••`, required, non-empty.
- Right-aligned **"Esqueci minha senha"** link below the fields — a non-functional placeholder (renders, no click handler), matching the prototype exactly. Real password-reset is explicitly out of scope for this page.
- Primary **"Entrar"** button — the shared `Button` component, full width, `isLoading` while the sign-in request is in flight.
- Footer line: **"Centro de Documentação ainda não tem conta? Cadastre-se"**, where "Cadastre-se" is a `Link` to `/sign-up` (still a placeholder page today — expected, not blocking).

## C. Submit flow

On submit, call `useAuth().signIn(email, password)`:

- **Success:** `navigate('/')`. The existing `RootRedirect` already waits for `loading` to settle and sends the user to `ROLE_HOME_PATH[role]` — with Section A's fallback in place, that resolves to `/centro`. No new redirect logic is written for this; it's pure reuse.
- **Failure:** Firebase rejects (wrong password, unknown email, etc.). Rather than mapping every Firebase error code individually, show one generic message via `toast.error('E-mail ou senha inválidos.')`, matching the existing `toast.error` convention already used for other mutation failures in this codebase (e.g. `useSendReportMutation`). Field-level Zod errors (empty/malformed input) stay inline under each `Input`, as usual — the toast is only for the auth call itself failing.
- **Loading state:** the submit button shows `isLoading` for the duration of the `signIn()` call. Fields are not explicitly disabled, matching the existing New Service Order form's pattern (only the button reflects the pending state).

## D. Guarding `/login` and `/sign-up` against already-authenticated users

A new route guard, `GuestRoute` (`src/routes/GuestRoute.tsx`), symmetric to the existing `ProtectedRoute.tsx`:

```tsx
export function GuestRoute() {
  const { user, loading } = useAuth()
  if (loading) return null
  if (user) return <Navigate to="/" replace />
  return <Outlet />
}
```

In `src/routes/index.tsx`, `/login` and `/sign-up` move under this guard:

```tsx
<Route element={<GuestRoute />}>
  <Route element={<LoginLayout />}>
    <Route path="/login" element={<LoginPage />} />
    <Route path="/sign-up" element={<SignUpPage />} />
  </Route>
</Route>
```

An already-authenticated user who navigates to `/login` (or `/sign-up`) is sent to `/`, and the existing `RootRedirect` takes it from there to their role's home. Same "render nothing while `loading`" pattern as `ProtectedRoute`, so there's no login-form flash before the redirect fires. This also covers `/sign-up` for free, matching CLAUDE.md's routing table, which already groups both routes under one "Public" guard entry.

## Testing

- **`src/hooks/auth.test.tsx`** — extend the existing role-resolution tests with one new case: `getIdTokenResult` resolves with no `role` claim → `role` falls back to `'documentation_center'`.
- **`src/routes/GuestRoute.test.tsx`** (new) — mirrors `ProtectedRoute.test.tsx`: renders nothing while `loading`; redirects to `/` when `user` is present; renders the nested route when `user` is `null`.
- **`src/pages/Login/index.test.tsx`** (new) — `vi.mock('@/hooks/auth')` for a mocked `signIn`, matching the pattern used elsewhere in this codebase:
  - Shows validation errors when submitting empty fields.
  - Calls `signIn(email, password)` with the entered values and navigates to `/` on success.
  - Shows `toast.error('E-mail ou senha inválidos.')` when `signIn` rejects, and does not navigate.
  - Submit button shows a loading state while `signIn` is in flight.
- **`src/routes/index.test.tsx`** — add one integration case alongside the existing routing tests: an authenticated user (any role) who is routed to `/login` is redirected to their role's home, not shown the login form. (The existing "redirects unauthenticated visitors from a protected route to /login" test already exercises the unauthenticated path through `GuestRoute` — `user: null` renders the nested route as before — so it needs no changes.)

## Non-goals

Real Firebase password-reset flow (link stays inert). Building out `/sign-up`'s actual form (only its route guard changes, per Section D — the page itself remains a placeholder). Mapping individual Firebase Auth error codes to distinct messages (one generic toast covers all sign-in failures).
