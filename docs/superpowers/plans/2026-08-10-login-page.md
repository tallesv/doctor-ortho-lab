# Login Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the blank `Placeholder` at `/login` with a real, working sign-in form, and mock every signed-in user's role as `documentation_center` until the real backend sets a role claim, so the whole app is reachable end-to-end through actual authentication instead of a disabled `ProtectedRoute`.

**Architecture:** Three independent, additive changes: (1) a one-line fallback in the existing `useAuth` role resolution, (2) a new `GuestRoute` guard — the mirror image of the existing `ProtectedRoute` — that keeps an already-authenticated user off `/login`/`/sign-up`, and (3) the Login page itself, built with the same React Hook Form + Zod + `Input`/`Button` pattern already used by every other form in this codebase. No new global state, no new API domain — this is pure reuse of `useAuth`, the existing route guard pattern, and the existing form pattern.

**Tech Stack:** React + TypeScript, React Router v7, React Hook Form + Zod, Firebase Auth (via the existing `useAuth` hook), `sonner` for toast errors, Vitest + React Testing Library.

## Global Constraints

- All UI text is Brazilian Portuguese (pt-BR).
- The role-mock fallback is `'documentation_center'` — no other role value.
- "Esqueci minha senha" is a non-functional placeholder link (renders, does nothing on click) — no real password-reset flow in this plan.
- Sign-in failures show one generic message: `toast.error('E-mail ou senha inválidos.')` — no per-Firebase-error-code mapping.
- `/sign-up`'s own page content is out of scope — only its route guard changes (it moves under `GuestRoute` alongside `/login`).
- Every task must leave `npm run build` (tsc), `npm test`, and `npm run lint` green before its commit.

---

### Task 1: Mock the role as `documentation_center` when no real claim exists

**Files:**
- Modify: `src/hooks/auth.tsx`
- Test: `src/hooks/auth.test.tsx`

**Interfaces:**
- Produces: no new exports. Behavior change only — `useAuth().role` now resolves to `'documentation_center'` (instead of `null`) for any signed-in user whose Firebase ID token has no `role` custom claim. Tasks 2 and 3 don't depend on this directly, but the whole flow (login → `RootRedirect` → `ROLE_HOME_PATH['documentation_center']` → `/centro`) only works end-to-end because of this fallback.

- [ ] **Step 1: Write the failing test**

In `src/hooks/auth.test.tsx`, add this test inside the existing `describe('AuthProvider / useAuth', ...)` block, after the `'exposes the role read from the ID token custom claim once signed in'` test:

```tsx
  it('mocks the role as documentation_center when the ID token has no role claim (temporary until the backend sets one)', async () => {
    mockedGetIdTokenResult.mockResolvedValue({ claims: {} } as never)
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)({ uid: '1' })
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() => expect(screen.getByText('user:documentation_center')).toBeInTheDocument())
  })
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/hooks/auth.test.tsx`
Expected: FAIL — the rendered text is `user:null` (role resolves to `null`, not `'documentation_center'`; `Consumer`'s template literal stringifies a `null` role as the text `"null"`).

- [ ] **Step 3: Change the fallback**

In `src/hooks/auth.tsx`, inside the `onAuthStateChanged` callback, change:

```ts
        // Role is read from a custom claim on the Firebase ID token. This
        // assumes the backend sets a `role` claim — unconfirmed against the
        // main app's real role model (see CLAUDE.md's Auth & Roles open question).
        const tokenResult = await getIdTokenResult(firebaseUser)
        setRole((tokenResult.claims.role as Role | undefined) ?? null)
```

to:

```ts
        // Role is read from a custom claim on the Firebase ID token. This
        // assumes the backend sets a `role` claim — unconfirmed against the
        // main app's real role model (see CLAUDE.md's Auth & Roles open question).
        const tokenResult = await getIdTokenResult(firebaseUser)
        // TEMPORARY: backend doesn't set a `role` claim yet. Mock every
        // signed-in user as Documentation Center until that's wired up.
        setRole((tokenResult.claims.role as Role | undefined) ?? 'documentation_center')
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/hooks/auth.test.tsx`
Expected: PASS, all 4 tests.

- [ ] **Step 5: Run the full suite and the build**

Run: `npm test -- --run`
Expected: PASS, all files (nothing else references this fallback directly, but this confirms no other test relied on `role` being `null` for an unclaimed token).

Run: `npm run build`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/hooks/auth.tsx src/hooks/auth.test.tsx
git commit -m "feat: mock role as documentation_center until backend sets a role claim"
```

---

### Task 2: `GuestRoute` — keep authenticated users off `/login` and `/sign-up`

**Files:**
- Create: `src/routes/GuestRoute.tsx`
- Test: `src/routes/GuestRoute.test.tsx`
- Modify: `src/routes/index.tsx`
- Modify: `src/routes/index.test.tsx`

**Interfaces:**
- Consumes: `useAuth()` from `@/hooks/auth` (`{ user: FirebaseUser | null, loading: boolean }`) — same hook `ProtectedRoute` already consumes.
- Produces: `GuestRoute` (named export) from `src/routes/GuestRoute.tsx`, a route-wrapper component with the same shape as `ProtectedRoute`: renders `<Outlet />` when there's no signed-in user, `null` while `loading`, and `<Navigate to="/" replace />` when a user is present. Task 3 does not depend on this directly — it only relies on `/login` staying reachable for unauthenticated visitors, which this task preserves.

- [ ] **Step 1: Write the failing test**

Create `src/routes/GuestRoute.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router'
import { GuestRoute } from './GuestRoute'
import { useAuth } from '@/hooks/auth'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: {} }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

function renderGuest(initialPath = '/login') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<div>Login page</div>} />
        </Route>
        <Route path="/" element={<div>Root</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('GuestRoute', () => {
  beforeEach(() => {
    mockedUseAuth.mockReset()
  })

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

  it('redirects to / when already authenticated', () => {
    mockedUseAuth.mockReturnValue({
      user: { uid: '1' } as never,
      role: 'admin',
      loading: false,
      signIn: vi.fn(),
      signOut: vi.fn(),
    })
    renderGuest()
    expect(screen.getByText('Root')).toBeInTheDocument()
    expect(screen.queryByText('Login page')).not.toBeInTheDocument()
  })

  it('renders the nested route when unauthenticated', () => {
    mockedUseAuth.mockReturnValue({
      user: null,
      role: null,
      loading: false,
      signIn: vi.fn(),
      signOut: vi.fn(),
    })
    renderGuest()
    expect(screen.getByText('Login page')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/routes/GuestRoute.test.tsx`
Expected: FAIL — `src/routes/GuestRoute.tsx` does not exist yet (module not found).

- [ ] **Step 3: Create `GuestRoute`**

Create `src/routes/GuestRoute.tsx`:

```tsx
import { Navigate, Outlet } from 'react-router'
import { useAuth } from '@/hooks/auth'

export function GuestRoute() {
  const { user, loading } = useAuth()

  if (loading) {
    return null
  }

  if (user) {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/routes/GuestRoute.test.tsx`
Expected: PASS, all 3 tests.

- [ ] **Step 5: Wire `GuestRoute` into the app's routes**

In `src/routes/index.tsx`, add the import alongside the other route-guard import:

```ts
import { ProtectedRoute, ROLE_HOME_PATH } from './ProtectedRoute'
import { GuestRoute } from './GuestRoute'
```

Then replace this block:

```tsx
      <Route element={<LoginLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/sign-up" element={<SignUpPage />} />
      </Route>
```

with:

```tsx
      <Route element={<GuestRoute />}>
        <Route element={<LoginLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/sign-up" element={<SignUpPage />} />
        </Route>
      </Route>
```

- [ ] **Step 6: Write the failing integration test**

In `src/routes/index.test.tsx`, add this test inside the existing `describe('AppRoutes', ...)` block, after the `'redirects unauthenticated visitors from a protected route to /login'` test:

```tsx
  it('redirects an authenticated user away from /login to their role home', () => {
    mockAuth('admin')
    renderAt('/login')
    expect(screen.getByRole('heading', { name: 'Fila de Solicitações' })).toBeInTheDocument()
  })
```

- [ ] **Step 7: Run the test to verify it fails, then passes**

Run: `npx vitest run src/routes/index.test.tsx`

Before Step 5's change, this test would FAIL (an authenticated user would still see the login form). Since Step 5 already landed above, run it now and confirm it PASSES, along with the rest of the file (8 tests total).

- [ ] **Step 8: Run the full suite, build, and lint**

Run: `npm test -- --run`
Expected: PASS, all files.

Run: `npm run build`
Expected: PASS.

Run: `npm run lint`
Expected: PASS, 0 warnings.

- [ ] **Step 9: Commit**

```bash
git add src/routes/GuestRoute.tsx src/routes/GuestRoute.test.tsx src/routes/index.tsx src/routes/index.test.tsx
git commit -m "feat: add GuestRoute to keep authenticated users off /login and /sign-up"
```

---

### Task 3: Build the Login page

**Files:**
- Modify: `src/pages/Login/index.tsx`
- Test: `src/pages/Login/index.test.tsx`

**Interfaces:**
- Consumes: `useAuth()` from `@/hooks/auth` (`signIn(email: string, password: string): Promise<void>`); `Button` (default export, `src/components/Button.tsx`, `isLoading?: boolean` prop); `Input` (default export, `src/components/Form/Input.tsx`, `label: string`, `error?: string` props, forwards the rest to a native `<input>`); `toast` from `sonner` (`toast.error(message: string)`); `useNavigate`/`Link` from `react-router`.
- Produces: nothing consumed by later tasks — this page is the final leaf of this plan. Must keep an `<h1>` (or any element with accessible role `heading`) whose name is exactly `'Entrar'` — `src/routes/index.test.tsx`'s existing `'redirects unauthenticated visitors from a protected route to /login'` test already asserts `screen.getByRole('heading', { name: 'Entrar' })` and must keep passing unmodified.

- [ ] **Step 1: Write the failing test**

Create `src/pages/Login/index.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router'
import { toast } from 'sonner'
import LoginPage from './index'
import { useAuth } from '@/hooks/auth'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: {} }))
vi.mock('@/hooks/auth')
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const mockedUseAuth = vi.mocked(useAuth)

function renderPage(signIn = vi.fn()) {
  mockedUseAuth.mockReturnValue({
    user: null,
    role: null,
    loading: false,
    signIn,
    signOut: vi.fn(),
  })
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<div>Root page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('LoginPage', () => {
  beforeEach(() => {
    vi.mocked(toast.error).mockReset()
  })

  it('shows validation errors when submitting empty fields', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByText('Informe o e-mail.')).toBeInTheDocument()
    expect(screen.getByText('Informe a senha.')).toBeInTheDocument()
  })

  it('signs in with the entered credentials and navigates to / on success', async () => {
    const user = userEvent.setup()
    const signIn = vi.fn().mockResolvedValue(undefined)
    renderPage(signIn)

    await user.type(screen.getByLabelText('E-mail'), 'centro@clinica.com.br')
    await user.type(screen.getByLabelText('Senha'), 'segredo123')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    await waitFor(() =>
      expect(signIn).toHaveBeenCalledWith('centro@clinica.com.br', 'segredo123'),
    )
    expect(await screen.findByText('Root page')).toBeInTheDocument()
  })

  it('shows a generic error toast and stays on the page when sign-in fails', async () => {
    const user = userEvent.setup()
    const signIn = vi.fn().mockRejectedValue(new Error('auth/invalid-credential'))
    renderPage(signIn)

    await user.type(screen.getByLabelText('E-mail'), 'centro@clinica.com.br')
    await user.type(screen.getByLabelText('Senha'), 'senha-errada')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('E-mail ou senha inválidos.'),
    )
    expect(screen.queryByText('Root page')).not.toBeInTheDocument()
  })

  it('shows a loading state on the submit button while signing in', async () => {
    const user = userEvent.setup()
    let resolveSignIn: () => void = () => {}
    const signIn = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSignIn = resolve
        }),
    )
    renderPage(signIn)

    await user.type(screen.getByLabelText('E-mail'), 'centro@clinica.com.br')
    await user.type(screen.getByLabelText('Senha'), 'segredo123')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(screen.getByRole('button', { name: 'Entrar' })).toBeDisabled()

    resolveSignIn()
    await waitFor(() => expect(screen.getByText('Root page')).toBeInTheDocument())
  })

  it('does not call signIn and shows no error toast when required fields are missing', async () => {
    const user = userEvent.setup()
    const signIn = vi.fn()
    renderPage(signIn)

    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    await screen.findByText('Informe o e-mail.')
    expect(signIn).not.toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/pages/Login/index.test.tsx`
Expected: FAIL — `LoginPage` still renders `<Placeholder title="Entrar" />`, none of the form fields or the "Entrar" button (as a submit control tied to `signIn`) exist yet.

- [ ] **Step 3: Implement the page**

Replace the contents of `src/pages/Login/index.tsx`:

```tsx
import { Link, useNavigate } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { useAuth } from '@/hooks/auth'
import Button from '@/components/Button'
import Input from '@/components/Form/Input'

const loginSchema = z.object({
  email: z.string().min(1, 'Informe o e-mail.').email('E-mail inválido.'),
  password: z.string().min(1, 'Informe a senha.'),
})

type LoginFormValues = z.infer<typeof loginSchema>

export default function LoginPage() {
  const navigate = useNavigate()
  const { signIn } = useAuth()
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({ resolver: zodResolver(loginSchema) })

  async function onSubmit(values: LoginFormValues) {
    try {
      await signIn(values.email, values.password)
      navigate('/')
    } catch {
      toast.error('E-mail ou senha inválidos.')
    }
  }

  return (
    <div>
      <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Entrar</h1>
      <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">Acesse sua conta Dr. Orto.</p>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-5 flex flex-col gap-4">
        <Input
          label="E-mail"
          type="email"
          placeholder="nome@clinica.com.br"
          {...register('email')}
          error={errors.email?.message}
        />
        <Input
          label="Senha"
          type="password"
          placeholder="••••••••"
          {...register('password')}
          error={errors.password?.message}
        />

        <div className="flex justify-end">
          <a
            href="#"
            onClick={(event) => event.preventDefault()}
            className="text-sm font-medium text-sky-600 hover:underline dark:text-sky-400"
          >
            Esqueci minha senha
          </a>
        </div>

        <Button type="submit" isLoading={isSubmitting} className="w-full">
          Entrar
        </Button>
      </form>

      <p className="mt-4 text-center text-sm text-gray-600 dark:text-gray-400">
        Centro de Documentação ainda não tem conta?{' '}
        <Link
          to="/sign-up"
          className="font-medium text-sky-600 hover:underline dark:text-sky-400"
        >
          Cadastre-se
        </Link>
      </p>
    </div>
  )
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/pages/Login/index.test.tsx`
Expected: PASS, all 5 tests.

- [ ] **Step 5: Run the full suite, build, and lint**

Run: `npm test -- --run`
Expected: PASS, all files — including `src/routes/index.test.tsx`'s pre-existing `'redirects unauthenticated visitors from a protected route to /login'` test, which now asserts against the real form's `<h1>Entrar</h1>` instead of `Placeholder`'s.

Run: `npm run build`
Expected: PASS.

Run: `npm run lint`
Expected: PASS, 0 warnings.

- [ ] **Step 6: Commit**

```bash
git add src/pages/Login/index.tsx src/pages/Login/index.test.tsx
git commit -m "feat: build the Login page"
```
