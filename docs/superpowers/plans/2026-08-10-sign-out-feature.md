# Sign-Out Feature Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a working sign-out action to the Navbar, so an authenticated user can actually get back to the login screen or switch accounts.

**Architecture:** The Navbar's static avatar becomes a clickable trigger for a small dropdown menu (built inline in `Navbar.tsx`, no new shared component) showing the signed-in email and a "Sair" action that calls the already-existing `useAuth().signOut()`. No new redirect logic is written — `ProtectedRoute` already reactively redirects to `/login` whenever `user` becomes `null`, which is exactly what happens once Firebase's `onAuthStateChanged` fires after sign-out.

**Tech Stack:** React + TypeScript, existing `useAuth`/`useTheme` hooks, Vitest + React Testing Library.

## Global Constraints

- All UI text is Brazilian Portuguese (pt-BR).
- The avatar's own appearance is unchanged (still the static "U" badge) — only its click behavior changes.
- No new shared "Menu"/"Dropdown" component — this is the first menu of its kind, built inline in `Navbar.tsx`.
- No explicit `navigate()` call after sign-out — rely entirely on `ProtectedRoute`'s existing reactive redirect.
- Every step must leave `npm run build` (tsc), `npm test`, and `npm run lint` green before its commit.

---

### Task 1: Sign-out menu in the Navbar

**Files:**
- Modify: `src/layout/DefaultLayout/Navbar.tsx`
- Test: `src/layout/DefaultLayout/Navbar.test.tsx` (new — `Navbar` currently has no test file)
- Test: `src/layout/DefaultLayout/index.test.tsx` (new — `DefaultLayout` currently has no test file)

**Interfaces:**
- Consumes: `useAuth()` from `@/hooks/auth` (`{ user: FirebaseUser | null, signOut: () => Promise<void> }` — `user.email: string | null`); `useTheme()` from `@/hooks/useTheme` (unchanged, already used by `Navbar`); `ProtectedRoute` from `@/routes/ProtectedRoute` (unchanged, already reactively redirects on `user === null`).
- Produces: nothing consumed by later tasks — this is the only task in this plan.

- [ ] **Step 1: Write the failing unit tests**

Create `src/layout/DefaultLayout/Navbar.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Navbar from './Navbar'
import { useAuth } from '@/hooks/auth'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: {} }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

function renderNavbar(signOut = vi.fn()) {
  mockedUseAuth.mockReturnValue({
    user: { email: 'centro@clinica.com.br' } as never,
    role: 'documentation_center',
    loading: false,
    signIn: vi.fn(),
    signOut,
  })
  return render(<Navbar onToggleSidebar={vi.fn()} />)
}

describe('Navbar', () => {
  beforeEach(() => {
    mockedUseAuth.mockReset()
  })

  it('keeps the user menu closed by default', () => {
    renderNavbar()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('opens the menu on click, showing the signed-in email and a Sair action', async () => {
    const user = userEvent.setup()
    renderNavbar()

    await user.click(screen.getByRole('button', { name: 'Menu do usuário' }))

    expect(screen.getByText('centro@clinica.com.br')).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Sair/ })).toBeInTheDocument()
  })

  it('closes the menu when clicking outside it', async () => {
    const user = userEvent.setup()
    renderNavbar()

    await user.click(screen.getByRole('button', { name: 'Menu do usuário' }))
    expect(screen.getByRole('menu')).toBeInTheDocument()

    fireEvent.mouseDown(document.body)

    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('closes the menu when pressing Escape', async () => {
    const user = userEvent.setup()
    renderNavbar()

    await user.click(screen.getByRole('button', { name: 'Menu do usuário' }))
    expect(screen.getByRole('menu')).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })

    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('calls signOut when Sair is clicked', async () => {
    const user = userEvent.setup()
    const signOut = vi.fn().mockResolvedValue(undefined)
    renderNavbar(signOut)

    await user.click(screen.getByRole('button', { name: 'Menu do usuário' }))
    await user.click(screen.getByRole('menuitem', { name: /Sair/ }))

    await waitFor(() => expect(signOut).toHaveBeenCalled())
  })

  it('shows a loading state on Sair while signing out, then closes the menu', async () => {
    const user = userEvent.setup()
    let resolveSignOut: () => void = () => {}
    const signOut = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSignOut = resolve
        }),
    )
    renderNavbar(signOut)

    await user.click(screen.getByRole('button', { name: 'Menu do usuário' }))
    await user.click(screen.getByRole('menuitem', { name: /Sair/ }))

    expect(screen.getByRole('menuitem', { name: /Saindo/ })).toBeDisabled()

    resolveSignOut()
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/layout/DefaultLayout/Navbar.test.tsx`
Expected: FAIL — `Navbar` still renders a plain, non-interactive avatar `<div>`; no `button` named `'Menu do usuário'`, no `menu`/`menuitem` roles exist yet.

- [ ] **Step 3: Implement the menu**

Replace the contents of `src/layout/DefaultLayout/Navbar.tsx`:

```tsx
import { useEffect, useRef, useState } from 'react'
import { Menu, Sun, Moon } from 'lucide-react'
import Wordmark from '@/components/Wordmark'
import { useTheme } from '@/hooks/useTheme'
import { useAuth } from '@/hooks/auth'

interface NavbarProps {
  onToggleSidebar: () => void
}

export default function Navbar({ onToggleSidebar }: NavbarProps) {
  const { theme, toggleTheme } = useTheme()
  const { user, signOut } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const [isSigningOut, setIsSigningOut] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return

    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false)
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [menuOpen])

  async function handleSignOut() {
    setIsSigningOut(true)
    await signOut()
    setMenuOpen(false)
    setIsSigningOut(false)
  }

  return (
    <header className="flex h-16 items-center justify-between border-b border-gray-200 bg-white px-4 dark:border-gray-700 dark:bg-gray-800">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="Alternar menu lateral"
          className="rounded-md p-2 text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700"
        >
          <Menu size={20} />
        </button>
        <Wordmark size="sm" />
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Alternar tema"
          className="rounded-md p-2 text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700"
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Menu do usuário"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-500 text-sm font-semibold text-white"
          >
            U
          </button>
          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-11 z-10 w-56 rounded-lg border border-gray-200 bg-white p-2 shadow-lg dark:border-gray-700 dark:bg-gray-800"
            >
              {user?.email && (
                <p className="truncate px-2 py-1.5 text-xs text-gray-500 dark:text-gray-400">
                  {user.email}
                </p>
              )}
              <hr className="my-1 border-gray-200 dark:border-gray-700" />
              <button
                type="button"
                role="menuitem"
                onClick={handleSignOut}
                disabled={isSigningOut}
                className="w-full rounded-md px-2 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50 dark:text-gray-300 dark:hover:bg-gray-700"
              >
                🚪 {isSigningOut ? 'Saindo...' : 'Sair'}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
```

Note: the "Sair" control is a plain `<button>`, not the shared `Button` component from `@/components/Button`. `Button`'s base styling (a solid sky-blue pill) is fixed and this codebase's `cn` utility (`src/utils/cn.ts`) is a plain class-string join, not a Tailwind-conflict-resolving merge — passing an overriding `className` would leave both the pill background and any override classes present in the DOM with an unpredictable winner. A menu item needs a completely different look (no background, left-aligned text), so it gets its own `disabled` + text-swap loading treatment instead, matching the same "swap label text while pending" convention already used in `NewBranchModal.tsx`/`ServiceOrders/Nova/index.tsx`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/layout/DefaultLayout/Navbar.test.tsx`
Expected: PASS, all 6 tests.

- [ ] **Step 5: Write the failing integration test**

This proves the full chain — clicking "Sair" actually gets the user back to `/login` — by composing the real `AuthProvider` and `ProtectedRoute` (not mocked), with only the Firebase SDK boundary mocked, matching the pattern already established in `src/hooks/auth.test.tsx`.

Note: the design spec suggested adding this case to `src/routes/index.test.tsx`, but that file's existing tests all mock `@/hooks/auth` directly at module scope (`vi.mock('@/hooks/auth')`), which returns a *static* value per test — it can't reactively flip from signed-in to signed-out mid-test the way this scenario needs. Proving the reactive redirect requires the real `AuthProvider` reacting to a real (mocked-at-the-SDK-level) `onAuthStateChanged` re-fire, so it lives in its own new file instead, scoped to exactly the components this feature touches (`DefaultLayout` + `Navbar` + `ProtectedRoute`) rather than the full app's route table.

Create `src/layout/DefaultLayout/index.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router'
import { onAuthStateChanged, getIdTokenResult, signOut } from 'firebase/auth'
import DefaultLayout from './index'
import { AuthProvider } from '@/hooks/auth'
import { ProtectedRoute } from '@/routes/ProtectedRoute'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: {} }))
vi.mock('firebase/auth', () => ({
  onAuthStateChanged: vi.fn(),
  getIdTokenResult: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
}))

const mockedOnAuthStateChanged = vi.mocked(onAuthStateChanged)
const mockedGetIdTokenResult = vi.mocked(getIdTokenResult)
const mockedSignOut = vi.mocked(signOut)

describe('DefaultLayout sign-out flow', () => {
  beforeEach(() => {
    mockedOnAuthStateChanged.mockReset()
    mockedGetIdTokenResult.mockReset()
    mockedSignOut.mockReset()
  })

  it('redirects to /login after signing out from a protected page', async () => {
    const user = userEvent.setup()
    mockedGetIdTokenResult.mockResolvedValue({
      claims: { role: 'documentation_center' },
    } as never)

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

- [ ] **Step 6: Run the test to verify it fails, then passes**

Run: `npx vitest run src/layout/DefaultLayout/index.test.tsx`

Before Step 3's `Navbar.tsx` change, this test would FAIL — there is no `button` named `'Menu do usuário'` to click. Since Step 3 already landed above, run it now and confirm it PASSES.

- [ ] **Step 7: Run the full suite, build, and lint**

Run: `npm test -- --run`
Expected: PASS, all files.

Run: `npm run build`
Expected: PASS.

Run: `npm run lint`
Expected: PASS, 0 warnings.

- [ ] **Step 8: Commit**

```bash
git add src/layout/DefaultLayout/Navbar.tsx src/layout/DefaultLayout/Navbar.test.tsx src/layout/DefaultLayout/index.test.tsx
git commit -m "feat: add sign-out action to the Navbar"
```
