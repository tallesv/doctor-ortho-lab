# Role Resolution — Design

## Context

This is Sub-project 1 of the backend integration decomposition ("Role Resolution"), previously blocked on a backend-side bug where the real `user_type` field didn't reliably persist — which is why `src/hooks/auth.tsx` has been mocking every signed-in user's role as `documentation_center` (gated behind `VITE_USE_MOCKS`) whenever their Firebase ID token had no recognized `role` custom claim. The backend is now confirmed ready. This spec removes that mock and implements real role resolution against the confirmed `GET /users/:firebaseId` endpoint.

Confirmed response shape (paraphrased from a real example):

```json
{
  "id": 166,
  "name": "Talles Vieira",
  "email": "talles17.a+centro@gmail.com",
  "firebase_id": "ry2WxYd634htiP0Y8GJMqejw7dA2",
  "admin": false,
  "user_type": "documentation_center",
  "...": "many other fields irrelevant to role resolution"
}
```

`user_type` is a broader enum shared with the rest of the main Rails app (`dentist | manager | medic | staff | auxiliar | aluno | documentation_center`), and `admin` is a separate boolean, set manually and independent of `user_type`.

## A. Data source: REST call replaces token claim

`src/hooks/auth.tsx`'s `onAuthStateChanged` callback currently reads `role` from a Firebase ID token custom claim (`tokenResult.claims.role`) via `getIdTokenResult`. That's replaced with a call to the real endpoint, using the existing `api()` client:

```ts
const userRecord = await api<{ user_type: string; admin: boolean }>(`/users/${firebaseUser.uid}`)
```

No new `@types` entry — this is a narrow, auth-specific shape (just the two fields role resolution needs), not the full user record. `src/@types/User.ts` doesn't match the real backend contract at all (speculative fields like `role`/`dateOfBirth` that don't exist in the real response) and is currently dead code — nothing calls its two consumer hooks (`useUsersQuery`/`useUserPreRegisterMutation`) from any page. Fixing that mismatch is out of scope here.

`getIdTokenResult` and the `firebase/auth` import for it are removed from `auth.tsx` entirely — nothing else in the file uses it once role no longer comes from the token.

## B. Role mapping

```ts
function mapUserRecordToRole(userRecord: { user_type: string; admin: boolean }): Role | null {
  if (userRecord.admin) return 'admin'
  if (userRecord.user_type === 'documentation_center') return 'documentation_center'
  if (userRecord.user_type === 'dentist') return 'orthodontist'
  return null
}
```

- `admin: true` always wins, checked first, regardless of `user_type`.
- `documentation_center` → `documentation_center` (identical string).
- `dentist` → `orthodontist` (the established mapping — orthodontists are `dentist`-type users in the main app).
- Everything else (`manager`, `medic`, `staff`, `auxiliar`, `aluno`, or any future/unrecognized value) → `null`. `ProtectedRoute` already redirects a `null` role to `/login` — no new UI needed.

`KNOWN_ROLES` and the `isKnownRole` check (previously validating a token claim against this app's three roles) are removed — validation now happens implicitly in `mapUserRecordToRole`'s explicit `if` chain instead.

## C. Removing the mock, and error handling

- The `useMocks`/`VITE_USE_MOCKS` check inside `auth.tsx` is deleted entirely, along with the `'documentation_center'` fallback. A failed or errored lookup (network failure, 404, unexpected response shape) resolves `role` to `null` — same safe-default reasoning as an unrecognized `user_type`, and preserves the existing `try/catch`'s established behavior of never leaving `role` stale while `user` is set (avoiding the `GuestRoute`/`RootRedirect` bounce this exact `try/catch` was added to prevent).
- `VITE_USE_MOCKS` itself is **not** removed from the codebase — `src/main.tsx` still uses it to gate the MSW worker, since Service Orders is still fully mocked (that's Sub-project 4, unrelated to this one).
- **Docs cleanup:**
  - `.env.example`'s comment above `VITE_USE_MOCKS` currently says the flag also mocks the role — that clause is removed; the flag no longer affects role resolution at all.
  - CLAUDE.md's "Temporary mock" paragraph under Auth & Roles is replaced with the real, confirmed mapping from Section B.
  - CLAUDE.md's Open Decision #1 (role model) is marked resolved, referencing the confirmed `user_type`/`admin` mapping.
  - CLAUDE.md's Open Decision #2 (server-side token verification) is marked resolved — already confirmed during the Branches integration sub-project that the backend does no server-side auth verification at all (`sem auth no backend`).

## Testing

- **`src/hooks/auth.test.tsx`** — the existing token-claim-based tests (which mock `getIdTokenResult`) are replaced with `api()`-call-based ones, mocking `fetch` (matching the pattern already established in `src/client/api.test.ts`):
  - `admin: true` resolves to `'admin'` regardless of `user_type`.
  - `user_type: 'documentation_center'` (with `admin: false`) resolves to `'documentation_center'`.
  - `user_type: 'dentist'` (with `admin: false`) resolves to `'orthodontist'`.
  - An unrecognized `user_type` (e.g. `'medic'`, `admin: false`) resolves to `null`.
  - A failed fetch resolves `role` to `null` without leaving `loading` stuck (mirrors the existing "still settles loading" test already in this file).
- **`src/routes/index.test.tsx`** — expected to need no changes, since it already mocks `@/hooks/auth` directly rather than exercising the underlying fetch/token mechanics — confirmed during plan-writing rather than assumed here.

## Non-goals

No changes to `src/@types/User.ts` or its two unused consumer hooks (`useUsersQuery`, `useUserPreRegisterMutation`) — out of scope, dead code unrelated to role resolution. No changes to `ProtectedRoute`, `GuestRoute`, or `RootRedirect` — all three already handle a `null` role correctly. No changes to the MSW/`VITE_USE_MOCKS` gating for Service Orders.
