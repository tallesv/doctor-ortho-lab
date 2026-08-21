# Orthodontist Account Creation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a Documentation Center or Admin user create an orthodontist account (Name, Email, CPF) from their respective Configurações page, with the app creating both the Firebase Auth account and the Rails user record, then emailing the new user a link to set their own password.

**Architecture:** A single orchestrating `useMutation` hook drives three sequential external calls — create a Firebase Auth user on a throwaway secondary Firebase App instance, `POST /users` to create the Rails record, then `sendPasswordResetEmail` — with automatic rollback of the Firebase account if the Rails call fails. A shared modal component (reused by both Centro and Admin Settings pages) wraps a `react-hook-form` + `zod` form around this hook, matching the existing `NewBranchModal` pattern.

**Tech Stack:** React, TypeScript, `react-hook-form` + `@hookform/resolvers/zod` + `zod`, `@tanstack/react-query`, `firebase/app` + `firebase/auth` (v10), `sonner` for toasts, Vitest + Testing Library.

## Global Constraints

- `POST /users` body is exactly `{ name, email, cpf }` — CPF sent as digits-only (non-digit characters stripped before sending). This is an **unconfirmed** backend contract (see spec Section A) — do not add other fields (e.g. no `firebaseId`, no `password`, no `user_type`).
- The Firebase Auth account is created via a **secondary Firebase App instance** (`initializeApp(app.options, uniqueName)`), never via the primary `auth` export from `src/config/firebase.ts` — creating a user on the primary instance would sign the current admin/center out of their own session.
- The throwaway password passed to `createUserWithEmailAndPassword` is `crypto.randomUUID()` — never displayed, logged, or transmitted anywhere. The real user sets their own password via the Firebase password-reset email.
- Rollback (`credentialUser.delete()`) happens **only** when the `POST /users` call fails — never when `sendPasswordResetEmail` fails (both accounts already exist correctly at that point).
- All toast copy is in Portuguese, matching the rest of the app.
- The existing `keysToSnakeCase`/outgoing-body convention (used elsewhere for request bodies) is **not** needed here — `name`, `email`, and `cpf` are already identical in camelCase and snake_case, so the plain object is sent directly with no transform.

---

## Task 1: CPF formatting and validation utility

**Files:**
- Create: `src/utils/cpf.ts`
- Test: `src/utils/cpf.test.ts`

**Interfaces:**
- Produces: `formatCpf(value: string): string` — progressive `000.000.000-00` mask. `isValidCpf(value: string): boolean` — real CPF checksum validation (accepts formatted or unformatted input; rejects wrong length and all-repeated-digit strings).

- [ ] **Step 1: Write the failing tests**

Create `src/utils/cpf.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { formatCpf, isValidCpf } from './cpf'

describe('formatCpf', () => {
  it('formats progressively as digits are typed', () => {
    expect(formatCpf('1')).toBe('1')
    expect(formatCpf('111')).toBe('111')
    expect(formatCpf('1114')).toBe('111.4')
    expect(formatCpf('111444777')).toBe('111.444.777')
    expect(formatCpf('11144477735')).toBe('111.444.777-35')
  })

  it('strips non-digit characters before formatting', () => {
    expect(formatCpf('111.444.777-35')).toBe('111.444.777-35')
  })

  it('truncates input beyond 11 digits', () => {
    expect(formatCpf('111444777355555')).toBe('111.444.777-35')
  })
})

describe('isValidCpf', () => {
  it('accepts a valid formatted CPF', () => {
    expect(isValidCpf('111.444.777-35')).toBe(true)
  })

  it('accepts a valid unformatted CPF', () => {
    expect(isValidCpf('11144477735')).toBe(true)
  })

  it('rejects a CPF with an invalid check digit', () => {
    expect(isValidCpf('111.444.777-36')).toBe(false)
  })

  it('rejects an all-repeated-digit string', () => {
    expect(isValidCpf('111.111.111-11')).toBe(false)
  })

  it('rejects the wrong length', () => {
    expect(isValidCpf('123')).toBe(false)
  })

  it('rejects an empty string', () => {
    expect(isValidCpf('')).toBe(false)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/utils/cpf.test.ts`
Expected: FAIL — `src/utils/cpf.ts` doesn't exist yet.

- [ ] **Step 3: Write the implementation**

Create `src/utils/cpf.ts`:

```ts
export function formatCpf(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11)
  return digits
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
}

function checkDigit(numbers: number[], length: number): number {
  let sum = 0
  for (let i = 0; i < length; i++) {
    sum += numbers[i] * (length + 1 - i)
  }
  const remainder = (sum * 10) % 11
  return remainder === 10 ? 0 : remainder
}

export function isValidCpf(value: string): boolean {
  const digits = value.replace(/\D/g, '')
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false

  const numbers = digits.split('').map(Number)
  return checkDigit(numbers, 9) === numbers[9] && checkDigit(numbers, 10) === numbers[10]
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/utils/cpf.test.ts`
Expected: PASS, all 10 tests green.

- [ ] **Step 5: Commit**

```bash
git add src/utils/cpf.ts src/utils/cpf.test.ts
git commit -m "feat: add CPF formatting and checksum validation utility"
```

---

## Task 2: Account creation orchestration hook

**Files:**
- Create: `src/shared/api/Users/useCreateOrthodontistAccountMutation.ts`
- Test: `src/shared/api/Users/useCreateOrthodontistAccountMutation.test.tsx`

**Interfaces:**
- Consumes: `api` from `@/client/api` (signature: `api<T>(path: string, options?: RequestInit): Promise<T>`), `app` from `@/config/firebase` (a `FirebaseApp`, used only for its `.options`).
- Produces: `useCreateOrthodontistAccountMutation()` — a `useMutation` result whose `mutate`/`mutateAsync` accepts `CreateOrthodontistAccountInput = { name: string; email: string; cpf: string }` and resolves to `{ emailSent: boolean }`. Also exports `EmailAlreadyInUseError` (a subclass of `Error`) — thrown when Firebase reports `auth/email-already-in-use`; the modal component (Task 3) catches this specifically to show an inline field error instead of the hook's generic toast.

- [ ] **Step 1: Write the failing tests**

Create `src/shared/api/Users/useCreateOrthodontistAccountMutation.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import { initializeApp, deleteApp, FirebaseError } from 'firebase/app'
import { getAuth, createUserWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth'
import {
  useCreateOrthodontistAccountMutation,
  EmailAlreadyInUseError,
} from './useCreateOrthodontistAccountMutation'
import { api } from '@/client/api'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({
  auth: { currentUser: null },
  app: { options: { apiKey: 'test-key' } },
}))
vi.mock('@/client/api')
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
  getAuth: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
}))

const mockedApi = vi.mocked(api)
const mockedCreateUser = vi.mocked(createUserWithEmailAndPassword)
const mockedSendReset = vi.mocked(sendPasswordResetEmail)
const mockedDeleteApp = vi.mocked(deleteApp)
const mockedInitializeApp = vi.mocked(initializeApp)
const mockedGetAuth = vi.mocked(getAuth)

const INPUT = { name: 'Ana Souza', email: 'ana@example.com', cpf: '111.444.777-35' }

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
  return { Wrapper, invalidateSpy }
}

function deleteUserMock() {
  return vi.fn().mockResolvedValue(undefined)
}

describe('useCreateOrthodontistAccountMutation', () => {
  beforeEach(() => {
    mockedApi.mockReset()
    mockedCreateUser.mockReset()
    mockedSendReset.mockReset()
    mockedDeleteApp.mockReset().mockResolvedValue(undefined)
    mockedInitializeApp.mockReset().mockReturnValue({ options: {} } as never)
    mockedGetAuth.mockReset().mockReturnValue({} as never)
    vi.mocked(toast.success).mockReset()
    vi.mocked(toast.error).mockReset()
    vi.mocked(toast.warning).mockReset()
  })

  it('creates the Firebase user, posts to /users, sends the reset email, invalidates users, and shows success', async () => {
    const deleteUser = deleteUserMock()
    mockedCreateUser.mockResolvedValue({ user: { delete: deleteUser } } as never)
    mockedApi.mockResolvedValue(undefined)
    mockedSendReset.mockResolvedValue(undefined)
    const { Wrapper, invalidateSpy } = createWrapper()

    const { result } = renderHook(() => useCreateOrthodontistAccountMutation(), {
      wrapper: Wrapper,
    })
    result.current.mutate(INPUT)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(mockedApi).toHaveBeenCalledWith('/users', {
      method: 'POST',
      body: JSON.stringify({ name: 'Ana Souza', email: 'ana@example.com', cpf: '11144477735' }),
    })
    expect(mockedSendReset).toHaveBeenCalledWith(expect.anything(), 'ana@example.com')
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['users'] })
    expect(toast.success).toHaveBeenCalled()
    expect(deleteUser).not.toHaveBeenCalled()
    expect(mockedDeleteApp).toHaveBeenCalled()
  })

  it('throws EmailAlreadyInUseError and does not call /users when Firebase reports the email is taken', async () => {
    mockedCreateUser.mockRejectedValue(
      new FirebaseError('auth/email-already-in-use', 'already in use'),
    )
    const { Wrapper } = createWrapper()

    const { result } = renderHook(() => useCreateOrthodontistAccountMutation(), {
      wrapper: Wrapper,
    })
    result.current.mutate(INPUT)

    await waitFor(() => expect(result.current.isError).toBe(true))

    expect(result.current.error).toBeInstanceOf(EmailAlreadyInUseError)
    expect(mockedApi).not.toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('shows a generic error toast for any other Firebase account-creation failure', async () => {
    mockedCreateUser.mockRejectedValue(new Error('network down'))
    const { Wrapper } = createWrapper()

    const { result } = renderHook(() => useCreateOrthodontistAccountMutation(), {
      wrapper: Wrapper,
    })
    result.current.mutate(INPUT)

    await waitFor(() => expect(result.current.isError).toBe(true))

    expect(mockedApi).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalled()
  })

  it('rolls back the Firebase user when POST /users fails', async () => {
    const deleteUser = deleteUserMock()
    mockedCreateUser.mockResolvedValue({ user: { delete: deleteUser } } as never)
    mockedApi.mockRejectedValue(new Error('validation failed'))
    const { Wrapper } = createWrapper()

    const { result } = renderHook(() => useCreateOrthodontistAccountMutation(), {
      wrapper: Wrapper,
    })
    result.current.mutate(INPUT)

    await waitFor(() => expect(result.current.isError).toBe(true))

    expect(deleteUser).toHaveBeenCalled()
    expect(mockedSendReset).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalled()
  })

  it('does not roll back and shows a warning toast when the reset email fails to send', async () => {
    const deleteUser = deleteUserMock()
    mockedCreateUser.mockResolvedValue({ user: { delete: deleteUser } } as never)
    mockedApi.mockResolvedValue(undefined)
    mockedSendReset.mockRejectedValue(new Error('email service down'))
    const { Wrapper, invalidateSpy } = createWrapper()

    const { result } = renderHook(() => useCreateOrthodontistAccountMutation(), {
      wrapper: Wrapper,
    })
    result.current.mutate(INPUT)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(deleteUser).not.toHaveBeenCalled()
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['users'] })
    expect(toast.warning).toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/shared/api/Users/useCreateOrthodontistAccountMutation.test.tsx`
Expected: FAIL — the hook module doesn't exist yet.

- [ ] **Step 3: Write the implementation**

Create `src/shared/api/Users/useCreateOrthodontistAccountMutation.ts`:

```ts
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { initializeApp, deleteApp, FirebaseError } from 'firebase/app'
import { getAuth, createUserWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth'
import { toast } from 'sonner'
import { api } from '@/client/api'
import { app } from '@/config/firebase'

export interface CreateOrthodontistAccountInput {
  name: string
  email: string
  cpf: string
}

interface MutationResult {
  emailSent: boolean
}

// Thrown specifically so the calling form (CreateOrthodontistAccountModal)
// can show an inline error under the Email field instead of the generic
// toast this hook shows for every other failure.
export class EmailAlreadyInUseError extends Error {}

export function useCreateOrthodontistAccountMutation() {
  const queryClient = useQueryClient()

  return useMutation<MutationResult, Error, CreateOrthodontistAccountInput>({
    mutationFn: async ({ name, email, cpf }) => {
      // A secondary, throwaway Firebase App instance — creating a user via
      // the primary `auth` export would sign the current admin/center out
      // of their own session, since createUserWithEmailAndPassword signs in
      // as the newly created user on whichever app instance it's called on.
      const secondaryApp = initializeApp(app.options, `secondary-${Date.now()}`)
      const secondaryAuth = getAuth(secondaryApp)

      try {
        let credentialUser: { delete: () => Promise<void> }
        try {
          const credential = await createUserWithEmailAndPassword(
            secondaryAuth,
            email,
            crypto.randomUUID(), // throwaway — never shown/transmitted; the real user sets their own password via the reset-email link below
          )
          credentialUser = credential.user
        } catch (error) {
          if (error instanceof FirebaseError && error.code === 'auth/email-already-in-use') {
            throw new EmailAlreadyInUseError('Este e-mail já possui uma conta.')
          }
          throw error
        }

        try {
          await api('/users', {
            method: 'POST',
            body: JSON.stringify({ name, email, cpf: cpf.replace(/\D/g, '') }),
          })
        } catch (error) {
          // Roll back so a retry doesn't immediately fail Step 1 with
          // auth/email-already-in-use for an account with no Rails record.
          await credentialUser.delete()
          throw error
        }

        try {
          await sendPasswordResetEmail(secondaryAuth, email)
        } catch {
          // Both accounts already exist correctly at this point — no
          // confirmed way to delete the Rails-side record, so this is
          // surfaced as a warning rather than rolled back or failed.
          return { emailSent: false }
        }

        return { emailSent: true }
      } finally {
        await deleteApp(secondaryApp)
      }
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      if (result.emailSent) {
        toast.success(
          'Conta criada com sucesso. Enviamos um e-mail para o novo usuário definir a senha.',
        )
      } else {
        toast.warning(
          'Conta criada, mas não foi possível enviar o e-mail. Peça para o usuário usar "Esqueci minha senha" na tela de login.',
        )
      }
    },
    onError: (error) => {
      // EmailAlreadyInUseError is handled inline by the caller (see
      // CreateOrthodontistAccountModal) — no generic toast for it.
      if (error instanceof EmailAlreadyInUseError) return
      toast.error('Não foi possível criar a conta.')
    },
  })
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/shared/api/Users/useCreateOrthodontistAccountMutation.test.tsx`
Expected: PASS, all 5 tests green.

- [ ] **Step 5: Commit**

```bash
git add src/shared/api/Users/useCreateOrthodontistAccountMutation.ts src/shared/api/Users/useCreateOrthodontistAccountMutation.test.tsx
git commit -m "feat: add orthodontist account creation mutation with Firebase/Rails rollback"
```

---

## Task 3: Shared creation modal

**Files:**
- Create: `src/pages/Settings/CreateOrthodontistAccountModal.tsx`
- Test: `src/pages/Settings/CreateOrthodontistAccountModal.test.tsx`

**Interfaces:**
- Consumes: `Modal` (`src/components/Modal.tsx`, props `{ open: boolean; onClose: () => void; title: string; children: ReactNode }`), `Input` (`src/components/Form/Input.tsx`, props include `label: string; error?: string` plus native input props), `Button` (`src/components/Button.tsx`, props include `isLoading?: boolean` plus native button props), `formatCpf`/`isValidCpf` from `@/utils/cpf` (Task 1), `useCreateOrthodontistAccountMutation`/`EmailAlreadyInUseError` from `@/shared/api/Users/useCreateOrthodontistAccountMutation` (Task 2).
- Produces: `CreateOrthodontistAccountModal` (default export), props `{ open: boolean; onClose: () => void }` — consumed by both Settings pages in Tasks 4 and 5.

- [ ] **Step 1: Write the failing tests**

Create `src/pages/Settings/CreateOrthodontistAccountModal.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, createUserWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth'
import CreateOrthodontistAccountModal from './CreateOrthodontistAccountModal'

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
  getAuth: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
}))

const mockedCreateUser = vi.mocked(createUserWithEmailAndPassword)
const mockedSendReset = vi.mocked(sendPasswordResetEmail)
const mockedInitializeApp = vi.mocked(initializeApp)
const mockedGetAuth = vi.mocked(getAuth)
const mockedDeleteApp = vi.mocked(deleteApp)

function renderModal(onClose = vi.fn()) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <CreateOrthodontistAccountModal open onClose={onClose} />
    </QueryClientProvider>,
  )
  return { onClose }
}

describe('CreateOrthodontistAccountModal', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    mockedCreateUser.mockReset()
    mockedSendReset.mockReset()
    mockedInitializeApp.mockReset().mockReturnValue({ options: {} } as never)
    mockedGetAuth.mockReset().mockReturnValue({} as never)
    mockedDeleteApp.mockReset().mockResolvedValue(undefined)
  })

  it('renders the dialog with the three fields', () => {
    renderModal()
    expect(screen.getByRole('dialog', { name: 'Criar conta de ortodontista' })).toBeInTheDocument()
    expect(screen.getByLabelText('Nome')).toBeInTheDocument()
    expect(screen.getByLabelText('E-mail')).toBeInTheDocument()
    expect(screen.getByLabelText('CPF')).toBeInTheDocument()
  })

  it('shows required-field validation errors on empty submit', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    expect(await screen.findByText('Informe o nome.')).toBeInTheDocument()
    expect(screen.getByText('Informe o e-mail.')).toBeInTheDocument()
    expect(screen.getByText('CPF inválido.')).toBeInTheDocument()
  })

  it('blocks submission on an invalid CPF checksum', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.type(screen.getByLabelText('Nome'), 'Ana Souza')
    await user.type(screen.getByLabelText('E-mail'), 'ana@example.com')
    await user.type(screen.getByLabelText('CPF'), '11144477736')
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    expect(await screen.findByText('CPF inválido.')).toBeInTheDocument()
    expect(mockedCreateUser).not.toHaveBeenCalled()
  })

  it('formats the CPF field as the user types', async () => {
    const user = userEvent.setup()
    renderModal()

    await user.type(screen.getByLabelText('CPF'), '11144477735')

    expect(screen.getByLabelText('CPF')).toHaveValue('111.444.777-35')
  })

  it('creates the account and closes the modal on success', async () => {
    const user = userEvent.setup()
    mockedCreateUser.mockResolvedValue({ user: { delete: vi.fn() } } as never)
    vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 201 }))
    mockedSendReset.mockResolvedValue(undefined)
    const { onClose } = renderModal()

    await user.type(screen.getByLabelText('Nome'), 'Ana Souza')
    await user.type(screen.getByLabelText('E-mail'), 'ana@example.com')
    await user.type(screen.getByLabelText('CPF'), '11144477735')
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('shows an inline email error when Firebase reports the email is already in use', async () => {
    const user = userEvent.setup()
    const { FirebaseError } = await import('firebase/app')
    mockedCreateUser.mockRejectedValue(
      new FirebaseError('auth/email-already-in-use', 'already in use'),
    )
    renderModal()

    await user.type(screen.getByLabelText('Nome'), 'Ana Souza')
    await user.type(screen.getByLabelText('E-mail'), 'ana@example.com')
    await user.type(screen.getByLabelText('CPF'), '11144477735')
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    expect(await screen.findByText('Este e-mail já possui uma conta.')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/pages/Settings/CreateOrthodontistAccountModal.test.tsx`
Expected: FAIL — the component doesn't exist yet.

- [ ] **Step 3: Write the implementation**

Create `src/pages/Settings/CreateOrthodontistAccountModal.tsx`:

```tsx
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import Modal from '@/components/Modal'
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

interface CreateOrthodontistAccountModalProps {
  open: boolean
  onClose: () => void
}

export default function CreateOrthodontistAccountModal({
  open,
  onClose,
}: CreateOrthodontistAccountModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })
  const { mutate, isPending } = useCreateOrthodontistAccountMutation()

  function handleClose() {
    reset()
    onClose()
  }

  function onSubmit(values: FormValues) {
    mutate(values, {
      onSuccess: handleClose,
      onError: (error) => {
        if (error instanceof EmailAlreadyInUseError) {
          setError('email', { message: error.message })
        }
      },
    })
  }

  return (
    <Modal open={open} onClose={handleClose} title="Criar conta de ortodontista">
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <Input label="Nome" {...register('name')} error={errors.name?.message} />
        <Input
          label="E-mail"
          type="email"
          {...register('email')}
          error={errors.email?.message}
        />
        <Input
          label="CPF"
          {...register('cpf', {
            onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
              event.target.value = formatCpf(event.target.value)
            },
          })}
          error={errors.cpf?.message}
        />
        <Button type="submit" isLoading={isPending} className="mt-2">
          {isPending ? 'Criando...' : 'Criar conta'}
        </Button>
      </form>
    </Modal>
  )
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/pages/Settings/CreateOrthodontistAccountModal.test.tsx`
Expected: PASS, all 6 tests green.

- [ ] **Step 5: Commit**

```bash
git add src/pages/Settings/CreateOrthodontistAccountModal.tsx src/pages/Settings/CreateOrthodontistAccountModal.test.tsx
git commit -m "feat: add shared orthodontist-account-creation modal"
```

---

## Task 4: Wire up Centro Settings page

**Files:**
- Modify: `src/pages/Centro/Settings/index.tsx`
- Test: `src/pages/Centro/Settings/index.test.tsx`

**Interfaces:**
- Consumes: `CreateOrthodontistAccountModal` from `@/pages/Settings/CreateOrthodontistAccountModal` (Task 3, props `{ open, onClose }`), `Button` from `@/components/Button`.

- [ ] **Step 1: Write the failing test**

Create `src/pages/Centro/Settings/index.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClientProvider, QueryClient } from '@tanstack/react-query'
import CentroSettingsPage from './index'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null }, app: { options: {} } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))
vi.mock('firebase/app', () => ({
  initializeApp: vi.fn(() => ({ options: {} })),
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
  getAuth: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
}))

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <CentroSettingsPage />
    </QueryClientProvider>,
  )
}

describe('CentroSettingsPage', () => {
  it('opens the create-orthodontist-account modal from the button', async () => {
    const user = userEvent.setup()
    renderPage()

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Criar conta de ortodontista' }))

    expect(
      screen.getByRole('dialog', { name: 'Criar conta de ortodontista' }),
    ).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/pages/Centro/Settings/index.test.tsx`
Expected: FAIL — the page still renders only `<Placeholder title="Configurações" />`, no button.

- [ ] **Step 3: Update the page**

Replace `src/pages/Centro/Settings/index.tsx`:

```tsx
import { useState } from 'react'
import Button from '@/components/Button'
import CreateOrthodontistAccountModal from '@/pages/Settings/CreateOrthodontistAccountModal'

export default function CentroSettingsPage() {
  const [isModalOpen, setModalOpen] = useState(false)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Configurações</h1>
        <Button type="button" onClick={() => setModalOpen(true)}>
          Criar conta de ortodontista
        </Button>
      </div>

      <CreateOrthodontistAccountModal open={isModalOpen} onClose={() => setModalOpen(false)} />
    </div>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/pages/Centro/Settings/index.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/pages/Centro/Settings/index.tsx src/pages/Centro/Settings/index.test.tsx
git commit -m "feat: add orthodontist account creation to Centro Settings"
```

---

## Task 5: Wire up Admin Settings page

**Files:**
- Modify: `src/pages/Admin/Settings/index.tsx`
- Test: `src/pages/Admin/Settings/index.test.tsx`

**Interfaces:**
- Consumes: same as Task 4 — `CreateOrthodontistAccountModal` from `@/pages/Settings/CreateOrthodontistAccountModal`, `Button` from `@/components/Button`.

- [ ] **Step 1: Write the failing test**

Create `src/pages/Admin/Settings/index.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClientProvider, QueryClient } from '@tanstack/react-query'
import AdminSettingsPage from './index'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null }, app: { options: {} } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))
vi.mock('firebase/app', () => ({
  initializeApp: vi.fn(() => ({ options: {} })),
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
  getAuth: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
}))

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <AdminSettingsPage />
    </QueryClientProvider>,
  )
}

describe('AdminSettingsPage', () => {
  it('opens the create-orthodontist-account modal from the button', async () => {
    const user = userEvent.setup()
    renderPage()

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Criar conta de ortodontista' }))

    expect(
      screen.getByRole('dialog', { name: 'Criar conta de ortodontista' }),
    ).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/pages/Admin/Settings/index.test.tsx`
Expected: FAIL — the page still renders only `<Placeholder title="Configurações" />`, no button.

- [ ] **Step 3: Update the page**

Replace `src/pages/Admin/Settings/index.tsx`:

```tsx
import { useState } from 'react'
import Button from '@/components/Button'
import CreateOrthodontistAccountModal from '@/pages/Settings/CreateOrthodontistAccountModal'

export default function AdminSettingsPage() {
  const [isModalOpen, setModalOpen] = useState(false)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Configurações</h1>
        <Button type="button" onClick={() => setModalOpen(true)}>
          Criar conta de ortodontista
        </Button>
      </div>

      <CreateOrthodontistAccountModal open={isModalOpen} onClose={() => setModalOpen(false)} />
    </div>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/pages/Admin/Settings/index.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/pages/Admin/Settings/index.tsx src/pages/Admin/Settings/index.test.tsx
git commit -m "feat: add orthodontist account creation to Admin Settings"
```

---

## Final check

- [ ] Run the full test suite: `npx vitest run`
- [ ] Run typecheck/lint per the project's usual commands (check `package.json` scripts, e.g. `npm run typecheck` / `npm run lint`)
- [ ] Manually confirm both `/centro/configuracoes` and `/admin/configuracoes` render the new button and modal (routes already exist in `src/routes/index.tsx` — no route changes needed)
