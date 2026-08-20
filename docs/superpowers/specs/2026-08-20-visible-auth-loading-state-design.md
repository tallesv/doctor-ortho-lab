# Visible Auth Loading State — Design

## Context

Talles reported a blank-page flash right after sign-in: Firebase auth resolves, the app navigates, and the page appears empty until the signed-in user's role has been fetched from the backend. The natural read of that symptom — "include the user fetch while sign-in" — turned out not to match the actual cause once traced.

`AuthProvider` (`src/hooks/auth.tsx`) already does the right thing: its `loading` state is set `true` the moment Firebase's `onAuthStateChanged` fires, and only flips back to `false` after the role lookup (`GET /users/:firebaseId`) resolves (success or failure). Sign-in and the role fetch are already one continuous loading window — nothing in that hook needs to change.

The actual bug is three route-guard components all rendering `return null` while `loading` is `true`: `RootRedirect` (`src/routes/index.tsx`), `ProtectedRoute` (`src/routes/ProtectedRoute.tsx`), and `GuestRoute` (`src/routes/GuestRoute.tsx`). `null` renders nothing — that's the blank page. This is a small, contained fix: give that already-correct loading state a visible UI.

## A. New `FullPageLoader` component

`src/components/FullPageLoader.tsx`, a standalone presentational component with no props:

```tsx
<div role="status" aria-label="Carregando" className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gray-100 dark:bg-gray-900">
  <Wordmark size="lg" className="flex-col" />
  <Loader2 className="animate-spin text-gray-400 dark:text-gray-500" size={24} />
</div>
```

Reuses `Wordmark` (`src/components/Wordmark.tsx`, the same brand lockup `LoginLayout` already shows) and `lucide-react`'s `Loader2` (already used by `Button` for its own loading spinner, so the spin visual is consistent with the rest of the app). The background classes match `LoginLayout`'s existing page background. `role="status"` + `aria-label="Carregando"` gives screen readers an actual loading announcement instead of silence, and gives tests one unambiguous, stable target — no reliance on `Wordmark`'s internal "Doctor"/"Ortho" split text nodes.

## B. Wiring — three one-line swaps

- `src/routes/index.tsx` (`RootRedirect`): `if (loading) return null` → `return <FullPageLoader />`
- `src/routes/ProtectedRoute.tsx`: `if (loading) { return null }` → `return <FullPageLoader />`
- `src/routes/GuestRoute.tsx`: `if (loading) { return null }` → `return <FullPageLoader />`

No changes anywhere else — not to `src/hooks/auth.tsx`, not to `LoginPage`'s submit handler. The loading state driving all three of these was already correct; only its rendering was missing.

## C. Testing

- New `src/components/FullPageLoader.test.tsx`: renders and asserts `screen.getByRole('status', { name: 'Carregando' })`.
- `src/routes/ProtectedRoute.test.tsx` and `src/routes/GuestRoute.test.tsx`: their existing "renders no content while auth is resolving" tests each gain a positive assertion (`screen.getByRole('status', { name: 'Carregando' })`) alongside the existing negative one (protected/nested content still absent).
- `src/routes/index.test.tsx`: one new test for `RootRedirect`'s loading state, following the same pattern (mock `loading: true`, assert the status role renders, assert no redirect has happened yet).

## Non-goals

No changes to `AuthProvider`'s state machine, `LoginPage`'s submit flow, or how/when the role fetch runs — all of that is already correct. No loading-state changes to any other page's own internal `isLoading` handling (e.g., `AdminQueuePage`'s "Carregando..." table row) — this is specifically about the pre-`DefaultLayout` auth-resolution window, not in-page data fetching.
