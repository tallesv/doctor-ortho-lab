# Visible Auth Loading State Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the blank page shown while auth/role data resolves with a visible loading screen, by swapping `return null` for a new `FullPageLoader` component in the three route guards that currently render nothing during `AuthProvider`'s `loading` state.

**Architecture:** One new, prop-less presentational component (`FullPageLoader`) reusing the existing `Wordmark` brand component and `lucide-react`'s `Loader2` spinner (already used by `Button`). Three one-line call-site swaps in `RootRedirect`, `ProtectedRoute`, and `GuestRoute`. No changes to `src/hooks/auth.tsx` — its `loading` state already correctly spans both Firebase auth resolution and the role fetch.

**Tech Stack:** React + TypeScript, `lucide-react`, Vitest + Testing Library.

## Global Constraints

- `npm run lint` has zero-warnings tolerance; `npm run build` runs `tsc` before bundling. Both must pass before any task is considered done.
- `FullPageLoader` must expose `role="status"` with `aria-label="Carregando"` so it has one stable, accessible query target for tests (`screen.getByRole('status', { name: 'Carregando' })`) — every test added in Task 2 depends on this exact contract.

---

### Task 1: Build `FullPageLoader`

**Files:**
- Create: `src/components/FullPageLoader.tsx`
- Test: `src/components/FullPageLoader.test.tsx`

**Interfaces:**
- Produces: `FullPageLoader` default export, no props — `<FullPageLoader />`. Consumed by Task 2's three call sites.

- [ ] **Step 1: Write the failing test**

Create `src/components/FullPageLoader.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import FullPageLoader from './FullPageLoader'

describe('FullPageLoader', () => {
  it('renders a status region announcing the app is loading', () => {
    render(<FullPageLoader />)

    expect(screen.getByRole('status', { name: 'Carregando' })).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- src/components/FullPageLoader.test.tsx`
Expected: FAIL — `./FullPageLoader` does not exist yet.

- [ ] **Step 3: Implement the component**

Create `src/components/FullPageLoader.tsx`:

```tsx
import { Loader2 } from 'lucide-react'
import Wordmark from '@/components/Wordmark'

export default function FullPageLoader() {
  return (
    <div
      role="status"
      aria-label="Carregando"
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gray-100 dark:bg-gray-900"
    >
      <Wordmark size="lg" className="flex-col" />
      <Loader2 className="animate-spin text-gray-400 dark:text-gray-500" size={24} />
    </div>
  )
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test -- src/components/FullPageLoader.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/FullPageLoader.tsx src/components/FullPageLoader.test.tsx
git commit -m "feat: add FullPageLoader for the auth-resolution loading state"
```

---

### Task 2: Wire `FullPageLoader` into the three route guards

**Files:**
- Modify: `src/routes/index.tsx`
- Modify: `src/routes/ProtectedRoute.tsx`
- Modify: `src/routes/GuestRoute.tsx`
- Modify: `src/routes/ProtectedRoute.test.tsx`
- Modify: `src/routes/GuestRoute.test.tsx`
- Modify: `src/routes/index.test.tsx`

**Interfaces:**
- Consumes: `FullPageLoader` (Task 1) from `@/components/FullPageLoader`.
- Produces: no new interfaces — `RootRedirect`, `ProtectedRoute`, `GuestRoute` keep their existing signatures; only their `loading` branch's rendered output changes.

- [ ] **Step 1: Write the failing tests**

In `src/routes/ProtectedRoute.test.tsx`, replace:

```tsx
  it('renders no protected content while auth is resolving', () => {
    mockedUseAuth.mockReturnValue({ user: null, role: null, loading: true, signIn: vi.fn(), signOut: vi.fn() })
    renderProtected(['admin'])
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument()
  })
```

With:

```tsx
  it('renders a loading state, not protected content, while auth is resolving', () => {
    mockedUseAuth.mockReturnValue({ user: null, role: null, loading: true, signIn: vi.fn(), signOut: vi.fn() })
    renderProtected(['admin'])
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Carregando' })).toBeInTheDocument()
  })
```

In `src/routes/GuestRoute.test.tsx`, replace:

```tsx
  it('renders no nested content while auth is resolving', () => {
    mockedUseAuth.mockReturnValue({
      user: null,
      role: null,
      loading: true,
      signIn: vi.fn(),
      signOut: vi.fn(),
    })
    renderGuest()
    expect(screen.queryByText('Login page')).not.toBeInTheDocument()
  })
```

With:

```tsx
  it('renders a loading state, not nested content, while auth is resolving', () => {
    mockedUseAuth.mockReturnValue({
      user: null,
      role: null,
      loading: true,
      signIn: vi.fn(),
      signOut: vi.fn(),
    })
    renderGuest()
    expect(screen.queryByText('Login page')).not.toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Carregando' })).toBeInTheDocument()
  })
```

In `src/routes/index.test.tsx`, add this new test immediately after the existing `'redirects the root path to the role home'` test (inside the same `describe('AppRoutes', ...)` block):

```tsx
  it('shows a loading state at the root path while auth is still resolving', () => {
    mockedUseAuth.mockReturnValue({
      user: null,
      role: null,
      loading: true,
      signIn: vi.fn(),
      signOut: vi.fn(),
    })
    renderAt('/')

    expect(screen.getByRole('status', { name: 'Carregando' })).toBeInTheDocument()
  })
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test -- src/routes/`
Expected: FAIL — the 3 new/changed `getByRole('status', ...)` assertions find nothing, since all three guards still `return null` while loading.

- [ ] **Step 3: Wire the component into all three guards**

In `src/routes/index.tsx`, add the import (alongside the other `@/...` imports):

```tsx
import FullPageLoader from '@/components/FullPageLoader'
```

Replace:

```tsx
function RootRedirect() {
  const { role, loading } = useAuth()
  if (loading) return null
  return <Navigate to={role ? ROLE_HOME_PATH[role] : '/login'} replace />
}
```

With:

```tsx
function RootRedirect() {
  const { role, loading } = useAuth()
  if (loading) return <FullPageLoader />
  return <Navigate to={role ? ROLE_HOME_PATH[role] : '/login'} replace />
}
```

In `src/routes/ProtectedRoute.tsx`, add the import:

```tsx
import FullPageLoader from '@/components/FullPageLoader'
```

Replace:

```tsx
  if (loading) {
    return null
  }
```

With:

```tsx
  if (loading) {
    return <FullPageLoader />
  }
```

In `src/routes/GuestRoute.tsx`, add the import:

```tsx
import FullPageLoader from '@/components/FullPageLoader'
```

Replace:

```tsx
  if (loading) {
    return null
  }
```

With:

```tsx
  if (loading) {
    return <FullPageLoader />
  }
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm test -- src/routes/`
Expected: PASS (all tests, including the 3 new/changed ones)

- [ ] **Step 5: Commit**

```bash
git add src/routes/index.tsx src/routes/ProtectedRoute.tsx src/routes/GuestRoute.tsx src/routes/index.test.tsx src/routes/ProtectedRoute.test.tsx src/routes/GuestRoute.test.tsx
git commit -m "feat: show a visible loading state during auth/role resolution"
```

---

## Self-Review Notes

- **Spec coverage:** Section A (new component) → Task 1. Section B (three call-site swaps) → Task 2 Step 3. Section C (testing) → Task 2 Steps 1 and 4. Non-goals respected: no changes to `src/hooks/auth.tsx` or `LoginPage` anywhere in this plan.
- **Placeholder scan:** No TBDs; every step shows literal code.
- **Type consistency:** `FullPageLoader` (Task 1, no props) is imported and used identically (`<FullPageLoader />`, no props passed) at all three Task 2 call sites. The `role="status"` / `aria-label="Carregando"` contract from Task 1 is the exact string every Task 2 test queries against — verified character-for-character against Task 1's own implementation and test.
