# Cadastrar Ortodontista Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move orthodontist-account creation from a Configurações-page modal to its own dedicated "Cadastrar Ortodontista" page (replacing the placeholder "Ortodontistas" nav item for Centro and Admin), and remove the now-purposeless Configurações page for all three roles.

**Architecture:** Reuse the existing `useCreateOrthodontistAccountMutation` hook and `cpf.ts` utility unchanged. Add a `variant` prop to the shared `Button` component (needed for the page's two side-by-side buttons of different visual weight), build one new shared page component (mirroring how `RealServiceOrderDetailPage` is already shared across roles with no per-role wrapper), then rewire routing/navigation and delete every file this replaces.

**Tech Stack:** React, TypeScript, `react-hook-form` + `@hookform/resolvers/zod` + `zod`, `@tanstack/react-query`, `react-router`, Vitest + Testing Library.

## Global Constraints

- Route paths do not change: `/centro/ortodontistas` and `/admin/ortodontistas` keep their existing URLs — only the page rendered there and the sidebar label change.
- Sidebar label for both roles' "Ortodontistas" entry becomes exactly **"Cadastrar Ortodontista"** (same `Users` icon, same position in the nav list).
- All three roles' "Configurações" nav entries and routes (`/centro/configuracoes`, `/orto/configuracoes`, `/admin/configuracoes`) are removed entirely, including Orto's — which never had the account-creation feature and is an unrelated, unconnected removal requested directly by Talles.
- `useCreateOrthodontistAccountMutation`, `EmailAlreadyInUseError`, and `src/utils/cpf.ts` (`formatCpf`, `isValidCpf`) are unchanged — no edits to their logic, only to a stale comment (see Task 3).
- Button variant: `Button`'s new `variant` prop defaults to `'primary'` so every existing call site keeps its current appearance without modification. `secondary` is an outlined/ghost style, not a new primary look.
- Page copy: heading **"Cadastrar Ortodontista"**, buttons **"Limpar"** (secondary, resets the form) and **"Criar Conta"** (primary/submit, "Criando..." while pending) — note the capitalization differs from the old modal's "Criar conta".
- Form layout: Nome/E-mail/CPF in one horizontal row, Limpar/Criar Conta in their own row below.
- `src/components/Modal.tsx` is untouched — still used by `NewBranchModal` and unrelated to this change.

---

## Task 1: `Button` secondary variant

**Files:**
- Modify: `src/components/Button.tsx`
- Test: `src/components/Button.test.tsx`

**Interfaces:**
- Produces: `Button`'s prop type gains `variant?: 'primary' | 'secondary'` (default `'primary'`). No other prop changes. Consumed by Task 2's new page for the "Limpar" button.

- [ ] **Step 1: Write the failing tests**

Add to `src/components/Button.test.tsx` (append inside the existing `describe('Button', ...)` block, after the last `it`):

```tsx
  it('applies the primary variant styles by default', () => {
    render(<Button>Salvar</Button>)
    expect(screen.getByRole('button', { name: 'Salvar' })).toHaveClass('bg-sky-500')
  })

  it('applies the secondary variant styles when variant="secondary"', () => {
    render(<Button variant="secondary">Limpar</Button>)
    const button = screen.getByRole('button', { name: 'Limpar' })
    expect(button).toHaveClass('border')
    expect(button).not.toHaveClass('bg-sky-500')
  })
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/components/Button.test.tsx`
Expected: FAIL on the second new test — `variant` prop doesn't exist yet, so `variant="secondary"` has no effect and the button still has `bg-sky-500`.

- [ ] **Step 3: Write the implementation**

Replace `src/components/Button.tsx` in full:

```tsx
import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '@/utils/cn'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  isLoading?: boolean
  variant?: 'primary' | 'secondary'
}

const VARIANT_CLASSES: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary: 'bg-sky-500 text-white hover:bg-sky-600',
  secondary:
    'border border-gray-300 bg-transparent text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800',
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { isLoading, disabled, className, children, variant = 'primary', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={isLoading || disabled}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    >
      {isLoading && <Loader2 size={16} className="animate-spin" />}
      {children}
    </button>
  )
})

export default Button
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/components/Button.test.tsx`
Expected: PASS, all 8 tests green (6 existing + 2 new).

- [ ] **Step 5: Commit**

```bash
git add src/components/Button.tsx src/components/Button.test.tsx
git commit -m "feat: add secondary variant to Button component"
```

---

## Task 2: Cadastrar Ortodontista page

**Files:**
- Create: `src/pages/Orthodontists/Cadastrar/index.tsx`
- Test: `src/pages/Orthodontists/Cadastrar/index.test.tsx`

**Interfaces:**
- Consumes: `Input` (`src/components/Form/Input.tsx`), `Button` (`src/components/Button.tsx`, from Task 1 — uses `variant="secondary"` for Limpar), `formatCpf`/`isValidCpf` (`src/utils/cpf.ts`), `useCreateOrthodontistAccountMutation`/`EmailAlreadyInUseError` (`src/shared/api/Users/useCreateOrthodontistAccountMutation.ts`).
- Produces: `CadastrarOrtodontistaPage` (default export, no props) — consumed directly by `src/routes/index.tsx` in Task 3, for both `/centro/ortodontistas` and `/admin/ortodontistas`.

- [ ] **Step 1: Write the failing tests**

Create `src/pages/Orthodontists/Cadastrar/index.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initializeApp, deleteApp } from 'firebase/app'
import {
  initializeAuth,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
} from 'firebase/auth'
import CadastrarOrtodontistaPage from './index'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({
  auth: { currentUser: null },
  app: { options: {} },
}))
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}))
vi.mock('firebase/app', () => ({
  initializeApp: vi.fn(),
  deleteApp: vi.fn(),
  FirebaseError: class MockFirebaseError extends Error {
    code: string
    constructor(code: string, message: string) {
      super(message)
      this.code = code
    }
  },
}))
vi.mock('firebase/auth', () => ({
  initializeAuth: vi.fn(),
  inMemoryPersistence: {},
  createUserWithEmailAndPassword: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
}))

const mockedCreateUser = vi.mocked(createUserWithEmailAndPassword)
const mockedSendReset = vi.mocked(sendPasswordResetEmail)
const mockedInitializeApp = vi.mocked(initializeApp)
const mockedInitializeAuth = vi.mocked(initializeAuth)
const mockedDeleteApp = vi.mocked(deleteApp)

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <CadastrarOrtodontistaPage />
    </QueryClientProvider>,
  )
}

describe('CadastrarOrtodontistaPage', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    mockedCreateUser.mockReset()
    mockedSendReset.mockReset()
    mockedInitializeApp.mockReset().mockReturnValue({ options: {} } as never)
    mockedInitializeAuth.mockReset().mockReturnValue({} as never)
    mockedDeleteApp.mockReset().mockResolvedValue(undefined)
  })

  it('renders the page heading and the three fields', () => {
    renderPage()
    expect(screen.getByRole('heading', { name: 'Cadastrar Ortodontista' })).toBeInTheDocument()
    expect(screen.getByLabelText('Nome')).toBeInTheDocument()
    expect(screen.getByLabelText('E-mail')).toBeInTheDocument()
    expect(screen.getByLabelText('CPF')).toBeInTheDocument()
  })

  it('shows required-field validation errors on empty submit', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Criar Conta' }))

    expect(await screen.findByText('Informe o nome.')).toBeInTheDocument()
    expect(screen.getByText('Informe o e-mail.')).toBeInTheDocument()
    expect(screen.getByText('CPF inválido.')).toBeInTheDocument()
  })

  it('blocks submission on an invalid CPF checksum', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.type(screen.getByLabelText('Nome'), 'Ana Souza')
    await user.type(screen.getByLabelText('E-mail'), 'ana@example.com')
    await user.type(screen.getByLabelText('CPF'), '11144477736')
    await user.click(screen.getByRole('button', { name: 'Criar Conta' }))

    expect(await screen.findByText('CPF inválido.')).toBeInTheDocument()
    expect(mockedCreateUser).not.toHaveBeenCalled()
  })

  it('formats the CPF field as the user types', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.type(screen.getByLabelText('CPF'), '11144477735')

    expect(screen.getByLabelText('CPF')).toHaveValue('111.444.777-35')
  })

  it('clears all fields when Limpar is clicked', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.type(screen.getByLabelText('Nome'), 'Ana Souza')
    await user.type(screen.getByLabelText('E-mail'), 'ana@example.com')
    await user.type(screen.getByLabelText('CPF'), '11144477735')

    await user.click(screen.getByRole('button', { name: 'Limpar' }))

    expect(screen.getByLabelText('Nome')).toHaveValue('')
    expect(screen.getByLabelText('E-mail')).toHaveValue('')
    expect(screen.getByLabelText('CPF')).toHaveValue('')
  })

  it('creates the account and resets the form on success', async () => {
    const user = userEvent.setup()
    mockedCreateUser.mockResolvedValue({
      user: { delete: vi.fn(), uid: 'firebase-uid-123' },
    } as never)
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({}), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    mockedSendReset.mockResolvedValue(undefined)
    renderPage()

    await user.type(screen.getByLabelText('Nome'), 'Ana Souza')
    await user.type(screen.getByLabelText('E-mail'), 'ana@example.com')
    await user.type(screen.getByLabelText('CPF'), '11144477735')
    await user.click(screen.getByRole('button', { name: 'Criar Conta' }))

    await waitFor(() => expect(screen.getByLabelText('Nome')).toHaveValue(''))
    expect(screen.getByLabelText('E-mail')).toHaveValue('')
    expect(screen.getByLabelText('CPF')).toHaveValue('')
  })

  it('shows an inline email error when Firebase reports the email is already in use', async () => {
    const user = userEvent.setup()
    const { FirebaseError } = await import('firebase/app')
    mockedCreateUser.mockRejectedValue(
      new FirebaseError('auth/email-already-in-use', 'already in use'),
    )
    renderPage()

    await user.type(screen.getByLabelText('Nome'), 'Ana Souza')
    await user.type(screen.getByLabelText('E-mail'), 'ana@example.com')
    await user.type(screen.getByLabelText('CPF'), '11144477735')
    await user.click(screen.getByRole('button', { name: 'Criar Conta' }))

    expect(await screen.findByText('Este e-mail já possui uma conta.')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/pages/Orthodontists/Cadastrar/index.test.tsx`
Expected: FAIL — the component doesn't exist yet.

- [ ] **Step 3: Write the implementation**

Create `src/pages/Orthodontists/Cadastrar/index.tsx`:

```tsx
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { ChangeEvent } from 'react'
import Input from '@/components/Form/Input'
import Button from '@/components/Button'
import { formatCpf, isValidCpf } from '@/utils/cpf'
import {
  useCreateOrthodontistAccountMutation,
  EmailAlreadyInUseError,
} from '@/shared/api/Users/useCreateOrthodontistAccountMutation'

const schema = z.object({
  name: z.string().min(1, 'Informe o nome.'),
  email: z.string().min(1, 'Informe o e-mail.').email('E-mail inválido.'),
  cpf: z.string().refine(isValidCpf, 'CPF inválido.'),
})

type FormValues = z.infer<typeof schema>

export default function CadastrarOrtodontistaPage() {
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })
  const { mutate, isPending } = useCreateOrthodontistAccountMutation()

  function onSubmit(values: FormValues) {
    mutate(values, {
      onSuccess: () => reset(),
      onError: (error) => {
        if (error instanceof EmailAlreadyInUseError) {
          setError('email', { message: error.message })
        }
      },
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
        Cadastrar Ortodontista
      </h1>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <div className="flex flex-row gap-4">
          <div className="flex-1">
            <Input label="Nome" {...register('name')} error={errors.name?.message} />
          </div>
          <div className="flex-1">
            <Input
              label="E-mail"
              type="email"
              {...register('email')}
              error={errors.email?.message}
            />
          </div>
          <div className="flex-1">
            <Input
              label="CPF"
              {...register('cpf', {
                onChange: (event: ChangeEvent<HTMLInputElement>) => {
                  event.target.value = formatCpf(event.target.value)
                },
              })}
              error={errors.cpf?.message}
            />
          </div>
        </div>

        <div className="flex gap-4">
          <Button type="button" variant="secondary" onClick={() => reset()}>
            Limpar
          </Button>
          <Button type="submit" isLoading={isPending}>
            {isPending ? 'Criando...' : 'Criar Conta'}
          </Button>
        </div>
      </form>
    </div>
  )
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/pages/Orthodontists/Cadastrar/index.test.tsx`
Expected: PASS, all 7 tests green.

- [ ] **Step 5: Commit**

```bash
git add src/pages/Orthodontists/Cadastrar/index.tsx src/pages/Orthodontists/Cadastrar/index.test.tsx
git commit -m "feat: add Cadastrar Ortodontista page"
```

---

## Task 3: Rewire navigation/routing and remove obsolete pages

**Files:**
- Modify: `src/routes/index.tsx`
- Modify: `src/layout/paths.ts`
- Modify: `src/layout/getAccessiblePaths.test.ts`
- Modify: `src/routes/index.test.tsx`
- Modify: `src/shared/api/Users/useCreateOrthodontistAccountMutation.ts` (comment only)
- Delete: `src/pages/Centro/Orthodontists/index.tsx`
- Delete: `src/pages/Admin/Orthodontists/index.tsx`
- Delete: `src/pages/Settings/CreateOrthodontistAccountModal.tsx`
- Delete: `src/pages/Settings/CreateOrthodontistAccountModal.test.tsx`
- Delete: `src/pages/Centro/Settings/index.tsx`
- Delete: `src/pages/Centro/Settings/index.test.tsx`
- Delete: `src/pages/Admin/Settings/index.tsx`
- Delete: `src/pages/Admin/Settings/index.test.tsx`
- Delete: `src/pages/Orto/Settings/index.tsx`

**Interfaces:**
- Consumes: `CadastrarOrtodontistaPage` from `@/pages/Orthodontists/Cadastrar` (Task 2).

- [ ] **Step 1: Update the nav-label test to the new expectations (write it failing first)**

Replace `src/layout/getAccessiblePaths.test.ts` in full:

```ts
import { describe, it, expect } from 'vitest'
import { getAccessiblePaths } from './getAccessiblePaths'

describe('getAccessiblePaths', () => {
  it('returns only items accessible to the documentation_center role', () => {
    const items = getAccessiblePaths('documentation_center')
    expect(items.map((item) => item.label)).toEqual([
      'Visão Geral',
      'Ordens de Serviço',
      'Cadastrar Ortodontista',
      'Filiais',
    ])
  })

  it('returns only items accessible to the orthodontist role', () => {
    const items = getAccessiblePaths('orthodontist')
    expect(items.map((item) => item.label)).toEqual(['Meus Relatórios'])
  })

  it('returns an empty array when role is null', () => {
    expect(getAccessiblePaths(null)).toEqual([])
  })
})
```

- [ ] **Step 2: Add the new route assertions to `src/routes/index.test.tsx` (write them failing first)**

Add these two `it` blocks inside the existing `describe('AppRoutes', ...)` block in `src/routes/index.test.tsx` (anywhere after the other route tests, before the closing `})`):

```tsx
  it('renders the Cadastrar Ortodontista page at /centro/ortodontistas for a documentation center', () => {
    mockAuth('documentation_center')
    renderAt('/centro/ortodontistas')
    expect(screen.getByRole('heading', { name: 'Cadastrar Ortodontista' })).toBeInTheDocument()
  })

  it('renders the Cadastrar Ortodontista page at /admin/ortodontistas for an admin', () => {
    mockAuth('admin')
    renderAt('/admin/ortodontistas')
    expect(screen.getByRole('heading', { name: 'Cadastrar Ortodontista' })).toBeInTheDocument()
  })
```

- [ ] **Step 3: Run both tests to verify they fail**

Run: `npx vitest run src/layout/getAccessiblePaths.test.ts src/routes/index.test.tsx`
Expected: FAIL — `getAccessiblePaths.test.ts` fails because `paths.ts` still has the old "Ortodontistas"/"Configurações" labels; the two new `routes/index.test.tsx` cases fail because those routes still render the old placeholder pages, not a "Cadastrar Ortodontista" heading.

- [ ] **Step 4: Update `src/layout/paths.ts`**

Replace `src/layout/paths.ts` in full:

```ts
import { LayoutDashboard, FileText, Users, Building2, ListChecks, type LucideIcon } from 'lucide-react'
import type { Role } from '@/@types'

export interface NavItem {
  label: string
  path: string
  icon: LucideIcon
  roles: Role[]
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Visão Geral', path: '/centro', icon: LayoutDashboard, roles: ['documentation_center'] },
  { label: 'Ordens de Serviço', path: '/centro/ordens-de-servico', icon: FileText, roles: ['documentation_center'] },
  { label: 'Cadastrar Ortodontista', path: '/centro/ortodontistas', icon: Users, roles: ['documentation_center'] },
  { label: 'Filiais', path: '/centro/filiais', icon: Building2, roles: ['documentation_center'] },

  { label: 'Meus Relatórios', path: '/orto', icon: FileText, roles: ['orthodontist'] },

  { label: 'Fila de Solicitações', path: '/admin', icon: ListChecks, roles: ['admin'] },
  { label: 'Centros de Documentação', path: '/admin/centros-de-documentacao', icon: Building2, roles: ['admin'] },
  { label: 'Cadastrar Ortodontista', path: '/admin/ortodontistas', icon: Users, roles: ['admin'] },
  { label: 'Relatórios', path: '/admin/relatorios', icon: FileText, roles: ['admin'] },
]
```

- [ ] **Step 5: Update `src/routes/index.tsx`**

Replace `src/routes/index.tsx` in full:

```tsx
import { Routes, Route, Navigate } from 'react-router'
import { useAuth } from '@/hooks/auth'
import FullPageLoader from '@/components/FullPageLoader'
import { ProtectedRoute, ROLE_HOME_PATH } from './ProtectedRoute'
import { GuestRoute } from './GuestRoute'
import DefaultLayout from '@/layout/DefaultLayout'
import LoginLayout from '@/layout/LoginLayout'
import LoginPage from '@/pages/Login'
import SignUpPage from '@/pages/SignUp'
import CentroOverviewPage from '@/pages/Centro/Overview'
import CentroServiceOrdersPage from '@/pages/Centro/ServiceOrders'
import CentroBranchesPage from '@/pages/Centro/Branches'
import OrtoReportsPage from '@/pages/Orto/Reports'
import AdminQueuePage from '@/pages/Admin/Queue'
import AdminDocumentationCentersPage from '@/pages/Admin/DocumentationCenters'
import AdminReportsPage from '@/pages/Admin/Reports'
import NewServiceOrderPage from '@/pages/Centro/ServiceOrders/Nova'
import RealServiceOrderDetailPage from '@/pages/ServiceOrders/RealDetail'
import CadastrarOrtodontistaPage from '@/pages/Orthodontists/Cadastrar'

function RootRedirect() {
  const { role, loading } = useAuth()
  if (loading) return <FullPageLoader />
  return <Navigate to={role ? ROLE_HOME_PATH[role] : '/login'} replace />
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />

      <Route element={<GuestRoute />}>
        <Route element={<LoginLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/sign-up" element={<SignUpPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['documentation_center']} />}>
        <Route element={<DefaultLayout />}>
          <Route path="/centro" element={<CentroOverviewPage />} />
          <Route path="/centro/ordens-de-servico" element={<CentroServiceOrdersPage />} />
          <Route path="/centro/ordens-de-servico/nova" element={<NewServiceOrderPage />} />
          <Route path="/centro/ordens-de-servico/:id" element={<RealServiceOrderDetailPage />} />
          <Route path="/centro/ortodontistas" element={<CadastrarOrtodontistaPage />} />
          <Route path="/centro/filiais" element={<CentroBranchesPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['orthodontist']} />}>
        <Route element={<DefaultLayout />}>
          <Route path="/orto" element={<OrtoReportsPage />} />
          <Route path="/orto/:id" element={<RealServiceOrderDetailPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
        <Route element={<DefaultLayout />}>
          <Route path="/admin" element={<AdminQueuePage />} />
          <Route path="/admin/centros-de-documentacao" element={<AdminDocumentationCentersPage />} />
          <Route path="/admin/ortodontistas" element={<CadastrarOrtodontistaPage />} />
          <Route path="/admin/relatorios" element={<AdminReportsPage />} />
          <Route path="/admin/relatorios/:id" element={<RealServiceOrderDetailPage />} />
        </Route>
      </Route>
    </Routes>
  )
}
```

- [ ] **Step 6: Delete the nine obsolete files**

```bash
git rm src/pages/Centro/Orthodontists/index.tsx
git rm src/pages/Admin/Orthodontists/index.tsx
git rm src/pages/Settings/CreateOrthodontistAccountModal.tsx
git rm src/pages/Settings/CreateOrthodontistAccountModal.test.tsx
git rm src/pages/Centro/Settings/index.tsx
git rm src/pages/Centro/Settings/index.test.tsx
git rm src/pages/Admin/Settings/index.tsx
git rm src/pages/Admin/Settings/index.test.tsx
git rm src/pages/Orto/Settings/index.tsx
```

- [ ] **Step 7: Fix the stale comment in `useCreateOrthodontistAccountMutation.ts`**

In `src/shared/api/Users/useCreateOrthodontistAccountMutation.ts`, find this comment (directly above `export class EmailAlreadyInUseError extends Error {}`):

```ts
// Thrown specifically so the calling form (CreateOrthodontistAccountModal)
// can show an inline error under the Email field instead of the generic
// toast this hook shows for every other failure.
```

Replace it with:

```ts
// Thrown specifically so the calling form (CadastrarOrtodontistaPage)
// can show an inline error under the Email field instead of the generic
// toast this hook shows for every other failure.
```

- [ ] **Step 8: Run the updated tests to verify they pass**

Run: `npx vitest run src/layout/getAccessiblePaths.test.ts src/routes/index.test.tsx`
Expected: PASS.

- [ ] **Step 9: Run the full suite, typecheck, and lint**

Run: `npx vitest run`
Expected: PASS — no leftover references to any deleted file (the deletions in Step 6 remove their own test files, so nothing orphaned should remain).

Run: `npx tsc -b`
Expected: clean, no errors (confirms nothing still imports a deleted page).

Run: `npm run lint`
Expected: clean.

- [ ] **Step 10: Commit**

```bash
git add -A
git commit -m "refactor: replace Configurações page with Cadastrar Ortodontista, remove obsolete placeholders"
```

---

## Final check

- [ ] Run the full test suite: `npx vitest run`
- [ ] Run `npx tsc -b` and `npm run lint`
- [ ] Manually confirm `/centro/ortodontistas` and `/admin/ortodontistas` show the sidebar label "Cadastrar Ortodontista" and render the new form, and that `/centro/configuracoes`, `/orto/configuracoes`, `/admin/configuracoes` no longer exist anywhere in the sidebar or routes
