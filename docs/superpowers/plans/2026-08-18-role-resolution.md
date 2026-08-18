# Role Resolution Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the temporary "mock every signed-in user as Documentation Center" fallback with real role resolution against the confirmed `GET /users/:firebaseId` endpoint.

**Architecture:** `src/hooks/auth.tsx`'s `onAuthStateChanged` callback currently derives `role` from a Firebase ID token custom claim (which the backend never actually sets) with a `VITE_USE_MOCKS`-gated fallback. That whole mechanism is replaced with a call to `api()` fetching the signed-in user's record, mapped to this app's `Role` type via a small, explicit function. No other file changes its own logic — `ProtectedRoute`, `GuestRoute`, and `RootRedirect` already handle a `null` role correctly and need no changes.

**Tech Stack:** React + TypeScript, the existing `api()` client (`@/client/api`), Firebase Auth SDK (`onAuthStateChanged` only — `getIdTokenResult` is removed entirely), Vitest + React Testing Library.

## Global Constraints

- Role mapping: `admin: true` on the user record always wins, checked first, regardless of `user_type`. Otherwise, `user_type: 'documentation_center'` → `'documentation_center'`, `user_type: 'dentist'` → `'orthodontist'`, everything else → `null`.
- `VITE_USE_MOCKS` is **not** removed from the codebase — it still gates the MSW mock REST layer for the still-fully-mocked Service Orders domain (a separate, later sub-project). Only its role-resolution usage in `auth.tsx` is removed.
- Every task must leave `npm run build` (tsc), `npm test`, and `npm run lint` green before its commit.

---

### Task 1: Replace token-claim role mock with real `GET /users/:firebaseId` resolution

**Files:**
- Modify: `src/hooks/auth.tsx`
- Modify: `src/hooks/auth.test.tsx`
- Modify: `src/layout/DefaultLayout/index.test.tsx`
- Modify: `.env.example`
- Modify: `CLAUDE.md`

**Interfaces:**
- Consumes: `api()` from `@/client/api` (already used throughout the app; not previously used inside `auth.tsx`).
- Produces: no new exports — `useAuth()`'s public shape (`{ user, role, loading, signIn, signOut }`) is unchanged. `mapUserRecordToRole` is a private, unexported function local to `auth.tsx`.

This task is not split further — `auth.tsx`'s change, its own test file, and the sign-out integration test in `DefaultLayout/index.test.tsx` (which also mocks the now-removed `getIdTokenResult`) are all directly coupled to the same removal and must land together to keep the build green throughout. `src/routes/index.test.tsx` was checked and needs no changes — it mocks `@/hooks/auth` as a whole module and never exercises `AuthProvider`'s internals.

- [ ] **Step 1: Write the failing tests**

Replace the contents of `src/hooks/auth.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { onAuthStateChanged } from 'firebase/auth'
import { AuthProvider, useAuth } from './auth'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('firebase/auth', () => ({
  onAuthStateChanged: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
}))

const mockedOnAuthStateChanged = vi.mocked(onAuthStateChanged)

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function Consumer() {
  const { user, role, loading } = useAuth()
  if (loading) return <div>loading</div>
  return <div>{user ? `user:${role}` : 'no user'}</div>
}

describe('AuthProvider / useAuth', () => {
  beforeEach(() => {
    mockedOnAuthStateChanged.mockReset()
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('starts in a loading state', () => {
    mockedOnAuthStateChanged.mockImplementation(() => () => {})
    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )
    expect(screen.getByText('loading')).toBeInTheDocument()
  })

  it('resolves admin role when the user record has admin: true, regardless of user_type', async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({ user_type: 'documentation_center', admin: true }),
    )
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

  it('maps user_type documentation_center to the documentation_center role', async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({ user_type: 'documentation_center', admin: false }),
    )
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)({ uid: '1' })
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() =>
      expect(screen.getByText('user:documentation_center')).toBeInTheDocument(),
    )
  })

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

  it('resolves an unrecognized user_type to a null role', async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ user_type: 'medic', admin: false }))
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)({ uid: '1' })
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() => expect(screen.getByText('user:null')).toBeInTheDocument())
  })

  it('resolves role to null (and still settles loading) when the user lookup fails', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 500 }))
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)({ uid: '1' })
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() => expect(screen.getByText('user:null')).toBeInTheDocument())
  })

  it('exposes a null user and role when signed out', async () => {
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)(null)
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() => expect(screen.getByText('no user')).toBeInTheDocument())
  })
})
```

Then update `src/layout/DefaultLayout/index.test.tsx`'s sign-out integration test, which also mocks the now-removed `getIdTokenResult`. Replace its contents:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import DefaultLayout from './index'
import { AuthProvider } from '@/hooks/auth'
import { ProtectedRoute } from '@/routes/ProtectedRoute'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('firebase/auth', () => ({
  onAuthStateChanged: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
}))

const mockedOnAuthStateChanged = vi.mocked(onAuthStateChanged)
const mockedSignOut = vi.mocked(signOut)

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('DefaultLayout sign-out flow', () => {
  beforeEach(() => {
    mockedOnAuthStateChanged.mockReset()
    mockedSignOut.mockReset()
    vi.stubGlobal('fetch', vi.fn())
  })

  it('redirects to /login after signing out from a protected page', async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({ user_type: 'documentation_center', admin: false }),
    )

    // Captures the real callback AuthProvider registers, so this test can
    // simulate Firebase re-invoking it with `null` after sign-out — the same
    // way the real SDK does, without a real network call.
    let authCallback: (user: unknown) => void = () => {}
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      authCallback = callback as (user: unknown) => void
      authCallback({ uid: '1', email: 'centro@clinica.com.br' })
      return () => {}
    })
    mockedSignOut.mockImplementation(async () => {
      authCallback(null)
    })

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/centro']}>
          <Routes>
            <Route element={<ProtectedRoute allowedRoles={['documentation_center']} />}>
              <Route element={<DefaultLayout />}>
                <Route path="/centro" element={<div>Centro home</div>} />
              </Route>
            </Route>
            <Route path="/login" element={<div>Login page</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    )

    await screen.findByText('Centro home')

    await user.click(screen.getByRole('button', { name: 'Menu do usuário' }))
    await user.click(screen.getByRole('menuitem', { name: /Sair/ }))

    await waitFor(() => expect(screen.getByText('Login page')).toBeInTheDocument())
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/hooks/auth.test.tsx src/layout/DefaultLayout/index.test.tsx`
Expected: FAIL — `auth.tsx` still reads `getIdTokenResult`/token claims, ignoring the mocked `fetch` responses entirely, so none of the new role-mapping assertions pass.

- [ ] **Step 3: Implement the new role resolution**

Replace the contents of `src/hooks/auth.tsx`:

```tsx
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth'
import { auth } from '@/config/firebase'
import { api } from '@/client/api'
import type { Role } from '@/@types'

interface AuthContextValue {
  user: FirebaseUser | null
  role: Role | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

// The main app's broader user_type enum includes several values unrelated to
// this module (manager, medic, staff, auxiliar, aluno — clinic-side roles);
// only these two carry meaning here. `admin` is a separate, manually-set
// flag, independent of user_type, and always takes priority when present.
function mapUserRecordToRole(userRecord: { user_type: string; admin: boolean }): Role | null {
  if (userRecord.admin) return 'admin'
  if (userRecord.user_type === 'documentation_center') return 'documentation_center'
  if (userRecord.user_type === 'dentist') return 'orthodontist'
  return null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<FirebaseUser | null>(null)
  const [role, setRole] = useState<Role | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setLoading(true)
      setUser(firebaseUser)

      if (firebaseUser) {
        try {
          const userRecord = await api<{ user_type: string; admin: boolean }>(
            `/users/${firebaseUser.uid}`,
          )
          setRole(mapUserRecordToRole(userRecord))
        } catch (error) {
          // A null role with a set `user` is exactly what GuestRoute and
          // RootRedirect need to redirect to /login rather than bounce
          // between routes forever.
          console.error("Failed to fetch the signed-in user's role", error)
          setRole(null)
        }
      } else {
        setRole(null)
      }

      setLoading(false)
    })

    return unsubscribe
  }, [])

  async function signIn(email: string, password: string) {
    await signInWithEmailAndPassword(auth, email, password)
  }

  async function signOut() {
    await firebaseSignOut(auth)
  }

  return (
    <AuthContext.Provider value={{ user, role, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components -- context provider and its consumer hook are intentionally colocated
export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/hooks/auth.test.tsx src/layout/DefaultLayout/index.test.tsx`
Expected: PASS — 7 tests in `auth.test.tsx`, 1 test in `DefaultLayout/index.test.tsx`.

- [ ] **Step 5: Update `.env.example`**

Replace the `VITE_USE_MOCKS` comment block:

```
# Dev-only: intercepts API calls with mock data until the Rails backend exists,
# and mocks every signed-in user's role as Documentation Center until the
# backend sets a real `role` claim on the Firebase ID token (see CLAUDE.md's
# Auth & Roles section). Set to false (or remove) against a real backend.
VITE_USE_MOCKS=true
```

with:

```
# Dev-only: intercepts API calls with mock data until the Rails backend exists
# for a given domain (currently only Service Orders — Branches already hits
# the real backend, and role resolution no longer depends on this flag at
# all). Set to false (or remove) once every domain is real.
VITE_USE_MOCKS=true
```

- [ ] **Step 6: Update `CLAUDE.md`**

Replace the `### Auth & Roles` section (including its now-obsolete "Temporary mock" paragraph):

```
### Auth & Roles — ⚠️ open question, read before implementing

This module assumes three roles: Documentation Center, Orthodontist, Admin. Confirm against the main app's actual role model before building `ProtectedRoute`/`getAccessiblePaths` — if the main app's roles are more limited (e.g. only `user`/`admin`), decide whether Documentation Center becomes a new top-level role or a sub-type nested under an existing one. This changes the shape of `ProtectedRoute.tsx` and `getAccessiblePaths.ts` non-trivially.

Separately: confirm whether the main app's Firebase Auth integration verifies the ID token server-side in Rails. If not, this module's new endpoints should still be built with proper token verification (`ruby-jwt`/JWKS) from day one rather than trusting a client-supplied identifier.

**Temporary mock (until the above is resolved):** `src/hooks/auth.tsx` mocks every signed-in user's role as `documentation_center` when the ID token has no (or an unrecognized) `role` claim — real claims always win when present. Gated behind `VITE_USE_MOCKS` (the same flag that gates the mock REST API), so it cannot fire against a real-backend build. Remove this fallback once the backend sets a real, confirmed `role` claim.
```

with:

```
### Auth & Roles

Confirmed: Documentation Center is a top-level `user_type` value on the existing `User` model (`user_type: 'documentation_center'`), alongside the main app's other clinic-side types (`dentist | manager | medic | staff | auxiliar | aluno`). Orthodontist maps to `user_type: 'dentist'`. Admin is a separate, manually-set boolean (`admin: true`) on the user record, independent of `user_type`, and always takes priority when set. Role is resolved via `GET /users/:firebaseId` (see `src/hooks/auth.tsx`'s `mapUserRecordToRole`) — not a Firebase ID token custom claim; the backend does not set one.

Confirmed: the backend does not verify the Firebase ID token server-side — every endpoint identifies its subject purely by a `firebaseId`/`:id` path or body parameter, trusting the client entirely. `ProtectedRoute`'s own security comment already documents this as a client-side-only convenience rather than a real boundary; this is now confirmed as the actual backend behavior for this module, not a hypothetical open question.
```

Then in the `## Open Decisions (confirm before implementing)` section, replace items 1 and 2:

```
1. Role model: how does Documentation Center fit into the main app's existing roles? (see "Auth & Roles" above)
2. Does Firebase ID token verification happen server-side today? If not, is a fix landing before or alongside this module?
```

with:

```
1. ~~Role model: how does Documentation Center fit into the main app's existing roles?~~ Resolved — see "Auth & Roles" above.
2. ~~Does Firebase ID token verification happen server-side today?~~ Resolved — no. See "Auth & Roles" above.
```

(Items 3 onward keep their existing numbers and text unchanged.)

- [ ] **Step 7: Run the full suite, build, and lint**

Run: `npm test -- --run`
Expected: PASS, all files — including `src/routes/index.test.tsx`, unaffected since it mocks `@/hooks/auth` as a whole module.

Run: `npm run build`
Expected: PASS.

Run: `npm run lint`
Expected: PASS, 0 warnings.

- [ ] **Step 8: Commit**

```bash
git add src/hooks/auth.tsx src/hooks/auth.test.tsx src/layout/DefaultLayout/index.test.tsx .env.example CLAUDE.md
git commit -m "feat: resolve role from GET /users/:firebaseId instead of a mocked ID token claim"
```
