# Sign-Out Feature — Design

## Context

`useAuth().signOut()` already exists and works (`src/hooks/auth.tsx`, wraps Firebase's `signOut`), but nothing in the UI calls it. `Navbar.tsx`'s avatar is a static "U" badge with no interaction at all. This gap became a real problem with the Login page feature: `GuestRoute` now redirects an authenticated user away from `/login`, so once someone signs in they have no way back to the login screen — or to switch accounts — without manually clearing browser storage. This spec adds the missing sign-out action.

## A. Component

The avatar in `src/layout/DefaultLayout/Navbar.tsx` becomes a clickable trigger for a small dropdown menu, built directly inline in `Navbar.tsx` — this is the first menu of its kind in the app, and extracting a reusable component before a second use case exists would be premature.

- Clicking the avatar toggles the menu open/closed.
- The open menu shows: the signed-in user's email (`useAuth().user?.email`) as a static label, a divider, then a "🚪 Sair" button.
- The menu closes on: clicking "Sair" (after sign-out completes), clicking outside the menu, or pressing Escape — the same interaction conventions already established by the existing `Modal` component (`src/components/Modal.tsx`), but as a lightweight popover, not a full modal backdrop/dialog.
- The avatar itself is visually unchanged (still the static "U" badge) — this feature is about the action, not a redesign of the avatar's appearance.

## B. Sign-out flow

Clicking "Sair" calls `useAuth().signOut()`, with the button showing `isLoading` (the shared `Button` component's existing prop) while the call is in flight — the same async-button convention used everywhere else in this codebase (Login's submit button, the report-upload button, etc.).

No explicit `navigate()` call is needed afterward: once Firebase's `onAuthStateChanged` fires with `null`, `useAuth()`'s `user`/`role` become `null`, and the currently-rendered page's `ProtectedRoute` reactively redirects to `/login` on its own — the same mechanism that already redirects an unauthenticated visitor away from any protected route today. The sign-out handler itself stays simple: call `signOut()`, close the menu, done.

## Testing

- **`src/layout/DefaultLayout/Navbar.test.tsx`** (new — `Navbar` currently has no test file):
  - The menu is closed by default; clicking the avatar opens it, showing the signed-in email and a "Sair" button.
  - Clicking outside the open menu closes it.
  - Pressing Escape closes it.
  - Clicking "Sair" calls `useAuth().signOut()`.
  - "Sair" shows a loading state while `signOut()` is in flight.
- **`src/routes/index.test.tsx`** — one new integration case: after sign-out, an authenticated user on a protected route (e.g. `/centro`) is redirected to `/login`, proving the reactive `ProtectedRoute` mechanism closes the loop end-to-end, not just that `signOut()` was called.

## Non-goals

No new shared "Menu"/"Dropdown" component (revisit if a second use case appears elsewhere in the app). No change to the avatar's visual appearance or content — it stays the static "U" badge. No "switch account" or multi-account support — signing out always returns to a single login form.
