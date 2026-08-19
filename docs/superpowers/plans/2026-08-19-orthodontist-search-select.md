# Orthodontist Search-Select Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the two free-text "Nome do Ortodontista"/"Email do Ortodontista" fields on Centro's "New Service Order" page with one searchable select backed by the real `GET /users` endpoint, so Centro picks an existing orthodontist instead of typing and finding out it's wrong only after submit.

**Architecture:** A new, independent data layer (`RealUser` type + `useOrthodontistsQuery` hook, fetching `GET /users` once with no query params — none filter server-side — and filtering to orthodontists client-side) feeds a new reusable `SearchSelect` UI component, wired into the existing Nova form via React Hook Form's `Controller`.

**Tech Stack:** React 19, TypeScript, TanStack Query, React Hook Form + Zod, MSW (`msw/node` in tests), Vitest + React Testing Library, Tailwind CSS v4.

## Global Constraints

- `GET /users` returns every user in the system regardless of query params — no server-side filter exists. Client-side filter to `userType === 'dentist'` for the orthodontist list.
- Each item in the response array has the same shape as the already-confirmed `GET /users/:firebaseId`: `id`, `name`, `email`, `firebase_id`, `admin`, `user_type`, plus other fields not needed here.
- Selecting an orthodontist replaces BOTH the old "Nome do Ortodontista" and "Email do Ortodontista" fields — one required field, not two.
- `service_order.patient_name` (sent on submit) comes from the selected orthodontist's real `name` — not a separately typed value. This is the established LGPD stand-in pattern (no real patient name is ever collected or shown in this app), unchanged in intent, just now sourced from a real record instead of free text.
- The existing "Ortodontista não encontrado para este e-mail." 404/422 inline error stays, now rendered under the new `SearchSelect` field instead of the old email `Input`.
- No changes to `src/shared/api/Users/useUsersQuery.ts`, `useUsersMutation.ts`, or `src/@types/User.ts` — left exactly as they are, still dead/unused.
- No changes to the credits check, file upload, dentition, or planning-opinion logic.
- No server-side search/debouncing — one eager fetch on mount, matching how `branchHooks.useList` already behaves on this same page.
- UI copy is Portuguese, matching existing tone/classes exactly.
- Test files mock Firebase via `vi.mock('@/config/firebase', () => ({ auth: { currentUser: null }, storage: {} }))`, mock `sonner`'s `toast`, mock `firebase/storage`, and use `setupServer`/`msw`'s `http`/`HttpResponse` — matching the existing pattern already in `src/pages/Centro/ServiceOrders/Nova/index.test.tsx`.

---

### Task 1: Data layer + `SearchSelect` component

**Files:**
- Create: `src/@types/RealUser.ts`
- Modify: `src/@types/index.ts`
- Create: `src/shared/api/Users/useOrthodontistsQuery.ts`
- Create: `src/components/Form/SearchSelect.tsx`
- Create: `src/components/Form/SearchSelect.test.tsx`

**Interfaces:**
- Produces: `RealUser` (`{ id: string; name: string; email: string; firebaseId: string; userType: string }`, exported from `@/@types`).
- Produces: `useOrthodontistsQuery()` (exported from `@/shared/api/Users/useOrthodontistsQuery`) — a TanStack Query read hook returning `{ data: RealUser[] | undefined, isLoading: boolean, isError: boolean }`, pre-filtered to `userType === 'dentist'`.
- Produces: `SearchSelect<T>` (default export from `@/components/Form/SearchSelect`) — props `{ label: string; options: T[]; getOptionKey: (option: T) => string; getOptionLabel: (option: T) => string; getOptionSearchText: (option: T) => string; value: T | null; onChange: (option: T) => void; error?: string; placeholder?: string; isLoading?: boolean }`.
- Consumes (existing, unmodified): `api` from `@/client/api`, `keysToCamelCase` from `@/shared/api/caseTransform`, `cn` from `@/utils/cn`.

- [ ] **Step 1: Create the `RealUser` type**

`src/@types/RealUser.ts`:

```ts
export interface RealUser {
  id: string
  name: string
  email: string
  firebaseId: string
  userType: string
}
```

- [ ] **Step 2: Export it from the `@types` barrel**

Add to `src/@types/index.ts` (as a new line, alongside the existing exports):

```ts
export type { RealUser } from './RealUser'
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc -b`
Expected: no errors.

- [ ] **Step 4: Create `useOrthodontistsQuery`**

`src/shared/api/Users/useOrthodontistsQuery.ts`:

```ts
import { useQuery } from '@tanstack/react-query'
import { api } from '@/client/api'
import { keysToCamelCase } from '@/shared/api/caseTransform'
import type { RealUser } from '@/@types'

// GET /users returns every user in the system regardless of query params —
// there is no server-side filter. This fetches the full list once and
// filters to orthodontists (user_type: 'dentist') client-side. The cache
// key stays the unfiltered resource name so a future consumer needing the
// raw list could reuse this same cached fetch.
export function useOrthodontistsQuery() {
  return useQuery({
    queryKey: ['users'],
    queryFn: async () => {
      const data = await api<unknown>('/users')
      return keysToCamelCase<RealUser[]>(data)
    },
    select: (users) => users.filter((user) => user.userType === 'dentist'),
  })
}
```

No dedicated test file for this hook — matching the established pattern for `branchHooks`/`realServiceOrdersByBranchHooks` (thin, direct data-fetching hooks in this codebase are proven through their consumer page, not standalone). It's exercised by Task 2's Nova page test.

- [ ] **Step 5: Typecheck**

Run: `npx tsc -b`
Expected: no errors.

- [ ] **Step 6: Write the failing tests for `SearchSelect`**

`src/components/Form/SearchSelect.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SearchSelect from './SearchSelect'

interface Option {
  id: string
  name: string
  email: string
}

const OPTIONS: Option[] = [
  { id: '1', name: 'Dra. Ana Souza', email: 'ana.souza@clinica.com.br' },
  { id: '2', name: 'Dr. Bruno Lima', email: 'bruno.lima@clinica.com.br' },
]

function renderSelect(overrides: Partial<React.ComponentProps<typeof SearchSelect<Option>>> = {}) {
  const handleChange = vi.fn()
  render(
    <SearchSelect<Option>
      label="Ortodontista"
      options={OPTIONS}
      getOptionKey={(o) => o.id}
      getOptionLabel={(o) => `${o.name} (${o.email})`}
      getOptionSearchText={(o) => `${o.name} ${o.email}`}
      value={null}
      onChange={handleChange}
      {...overrides}
    />,
  )
  return { handleChange }
}

describe('SearchSelect', () => {
  it('renders a label linked to the input', () => {
    renderSelect()
    expect(screen.getByLabelText('Ortodontista')).toBeInTheDocument()
  })

  it('shows all options when focused with an empty query', async () => {
    const user = userEvent.setup()
    renderSelect()

    await user.click(screen.getByLabelText('Ortodontista'))

    expect(screen.getByText('Dra. Ana Souza (ana.souza@clinica.com.br)')).toBeInTheDocument()
    expect(screen.getByText('Dr. Bruno Lima (bruno.lima@clinica.com.br)')).toBeInTheDocument()
  })

  it('filters options by name as the user types', async () => {
    const user = userEvent.setup()
    renderSelect()

    await user.click(screen.getByLabelText('Ortodontista'))
    await user.type(screen.getByLabelText('Ortodontista'), 'Bruno')

    expect(
      screen.queryByText('Dra. Ana Souza (ana.souza@clinica.com.br)'),
    ).not.toBeInTheDocument()
    expect(screen.getByText('Dr. Bruno Lima (bruno.lima@clinica.com.br)')).toBeInTheDocument()
  })

  it('filters options by email as the user types', async () => {
    const user = userEvent.setup()
    renderSelect()

    await user.click(screen.getByLabelText('Ortodontista'))
    await user.type(screen.getByLabelText('Ortodontista'), 'ana.souza')

    expect(screen.getByText('Dra. Ana Souza (ana.souza@clinica.com.br)')).toBeInTheDocument()
    expect(
      screen.queryByText('Dr. Bruno Lima (bruno.lima@clinica.com.br)'),
    ).not.toBeInTheDocument()
  })

  it('calls onChange and closes the dropdown when an option is clicked', async () => {
    const user = userEvent.setup()
    const { handleChange } = renderSelect()

    await user.click(screen.getByLabelText('Ortodontista'))
    await user.click(screen.getByText('Dra. Ana Souza (ana.souza@clinica.com.br)'))

    expect(handleChange).toHaveBeenCalledWith(OPTIONS[0])
    expect(
      screen.queryByText('Dr. Bruno Lima (bruno.lima@clinica.com.br)'),
    ).not.toBeInTheDocument()
  })

  it("shows the selected value's label when not focused", () => {
    renderSelect({ value: OPTIONS[0] })

    expect(screen.getByLabelText('Ortodontista')).toHaveValue(
      'Dra. Ana Souza (ana.souza@clinica.com.br)',
    )
  })

  it('shows a loading placeholder and disables the input while isLoading', () => {
    renderSelect({ isLoading: true })

    expect(screen.getByLabelText('Ortodontista')).toBeDisabled()
    expect(screen.getByLabelText('Ortodontista')).toHaveAttribute('placeholder', 'Carregando...')
  })

  it('shows a "no results" message when the query matches nothing', async () => {
    const user = userEvent.setup()
    renderSelect()

    await user.click(screen.getByLabelText('Ortodontista'))
    await user.type(screen.getByLabelText('Ortodontista'), 'inexistente')

    expect(screen.getByText('Nenhum resultado encontrado.')).toBeInTheDocument()
  })

  it('shows an error message and marks the input invalid', () => {
    renderSelect({ error: 'Selecione um ortodontista.' })

    expect(screen.getByText('Selecione um ortodontista.')).toBeInTheDocument()
    expect(screen.getByLabelText('Ortodontista')).toHaveAttribute('aria-invalid', 'true')
  })
})
```

Run: `npx vitest run src/components/Form/SearchSelect.test.tsx`
Expected: FAIL — `SearchSelect.tsx` doesn't exist yet.

- [ ] **Step 7: Implement `SearchSelect`**

`src/components/Form/SearchSelect.tsx`:

```tsx
import { useId, useState } from 'react'
import { cn } from '@/utils/cn'

interface SearchSelectProps<T> {
  label: string
  options: T[]
  getOptionKey: (option: T) => string
  getOptionLabel: (option: T) => string
  getOptionSearchText: (option: T) => string
  value: T | null
  onChange: (option: T) => void
  error?: string
  placeholder?: string
  isLoading?: boolean
}

export default function SearchSelect<T>({
  label,
  options,
  getOptionKey,
  getOptionLabel,
  getOptionSearchText,
  value,
  onChange,
  error,
  placeholder,
  isLoading,
}: SearchSelectProps<T>) {
  const inputId = useId()
  const errorId = `${inputId}-error`
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)

  const displayValue = isOpen ? query : (value ? getOptionLabel(value) : '')
  const filteredOptions = options.filter((option) =>
    getOptionSearchText(option).toLowerCase().includes(query.toLowerCase()),
  )

  function handleFocus() {
    setIsOpen(true)
    setQuery('')
  }

  function handleSelect(option: T) {
    onChange(option)
    setIsOpen(false)
    setQuery('')
  }

  function handleBlur() {
    setIsOpen(false)
    setQuery('')
  }

  return (
    <div className="relative flex flex-col gap-1">
      <label htmlFor={inputId} className="text-sm font-medium text-gray-700 dark:text-gray-300">
        {label}
      </label>
      <input
        id={inputId}
        role="combobox"
        aria-expanded={isOpen}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        autoComplete="off"
        disabled={isLoading}
        value={displayValue}
        placeholder={isLoading ? 'Carregando...' : placeholder}
        onChange={(event) => setQuery(event.target.value)}
        onFocus={handleFocus}
        onBlur={handleBlur}
        className={cn(
          'rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-sky-500 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100',
          error && 'border-red-500 dark:border-red-500',
        )}
      />
      {isOpen && !isLoading && options.length > 0 && (
        <ul className="absolute top-full z-10 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg dark:border-gray-700 dark:bg-gray-800">
          {filteredOptions.length === 0 && (
            <li className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">
              Nenhum resultado encontrado.
            </li>
          )}
          {filteredOptions.map((option) => (
            <li key={getOptionKey(option)}>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => handleSelect(option)}
                className="block w-full px-3 py-2 text-left text-sm text-gray-900 hover:bg-gray-100 dark:text-gray-100 dark:hover:bg-gray-700"
              >
                {getOptionLabel(option)}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p id={errorId} className="text-xs text-red-500">
          {error}
        </p>
      )}
    </div>
  )
}
```

`onMouseDown`'s `preventDefault()` on each option button stops the input from losing focus (and thus `onBlur` from firing and closing the dropdown) before the `onClick` handler runs — the standard pattern for click-to-select dropdowns built on a native text input.

- [ ] **Step 8: Run the tests**

Run: `npx vitest run src/components/Form/SearchSelect.test.tsx`
Expected: PASS (9 tests).

- [ ] **Step 9: Full verification**

Run: `npx tsc -b && npx eslint . && npx vitest run`
Expected: typecheck clean, lint clean, full suite green (no other file touched yet — no regressions possible, but confirms nothing broke).

- [ ] **Step 10: Commit**

```bash
git add src/@types/RealUser.ts src/@types/index.ts src/shared/api/Users/useOrthodontistsQuery.ts src/components/Form/SearchSelect.tsx src/components/Form/SearchSelect.test.tsx
git commit -m "feat: add orthodontist data layer and reusable SearchSelect component"
```

---

### Task 2: Nova page rewire

**Files:**
- Modify: `src/pages/Centro/ServiceOrders/Nova/index.tsx`
- Modify: `src/pages/Centro/ServiceOrders/Nova/index.test.tsx`

**Interfaces:**
- Consumes (from Task 1): `RealUser` from `@/@types`, `useOrthodontistsQuery` from `@/shared/api/Users/useOrthodontistsQuery`, `SearchSelect` (default export) from `@/components/Form/SearchSelect`.
- Consumes (existing, unmodified): `useCreateServiceOrderByEmail`, `ApiError` from `@/client/api`, `useFileUpload`, `branchHooks`, `Input`, `Button`.

- [ ] **Step 1: Rewrite the test file**

Replace the full contents of `src/pages/Centro/ServiceOrders/Nova/index.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Routes, Route } from 'react-router'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage'
import NewServiceOrderPage from './index'
import { useAuth } from '@/hooks/auth'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null }, storage: {} }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/hooks/auth')
vi.mock('firebase/storage', () => ({
  ref: vi.fn(),
  uploadBytes: vi.fn(),
  getDownloadURL: vi.fn(),
}))

const mockedUseAuth = vi.mocked(useAuth)
const mockedRef = vi.mocked(ref)
const mockedUploadBytes = vi.mocked(uploadBytes)
const mockedGetDownloadURL = vi.mocked(getDownloadURL)

const LOCAL_BRANCH = {
  id: 'branch-1',
  documentation_center_id: 'center-1',
  name: 'Unidade Matriz',
}

const RAW_USERS = [
  {
    id: 1,
    name: 'Dra. Ana Souza',
    email: 'ana.souza@clinica.com.br',
    firebase_id: 'firebase_ortho_1',
    admin: false,
    user_type: 'dentist',
  },
  {
    id: 2,
    name: 'Centro Exemplo',
    email: 'centro@exemplo.com.br',
    firebase_id: 'firebase_centro_1',
    admin: false,
    user_type: 'documentation_center',
  },
  {
    id: 3,
    name: 'Dr. Bruno Lima',
    email: 'bruno.lima@clinica.com.br',
    firebase_id: 'firebase_ortho_2',
    admin: false,
    user_type: 'dentist',
  },
]

function rawServiceOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: 99,
    branch_id: LOCAL_BRANCH.id,
    orthodontist_id: 1,
    order_number: 'OS-09999',
    status: 'sent',
    request_date: '2026-08-18',
    response_date: null,
    patient_name: 'Dra. Ana Souza',
    age: null,
    dentition: 'permanent',
    opinion: 'orthodontic',
    upper_arch: null,
    lower_arch: null,
    profile_teleradiography: null,
    created_at: '2026-08-18T10:00:00.000Z',
    updated_at: '2026-08-18T10:00:00.000Z',
    branch: { id: LOCAL_BRANCH.id, documentation_center_id: 'center-1', name: LOCAL_BRANCH.name },
    orthodontist: {
      id: 1,
      name: 'Dra. Ana Souza',
      email: 'ana.souza@clinica.com.br',
      phone_number: '',
      specialty: '',
      firebase_id: 'firebase_ortho_1',
    },
    ...overrides,
  }
}

const server = setupServer(
  http.get('*/users/:firebaseId/branches', () => HttpResponse.json([LOCAL_BRANCH])),
  http.get('*/users', () => HttpResponse.json(RAW_USERS)),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
beforeEach(() => {
  mockedRef.mockReset()
  mockedUploadBytes.mockReset()
  mockedGetDownloadURL.mockReset()
  mockedRef.mockImplementation((_storage, path) => ({ fullPath: path }) as never)
  mockedUploadBytes.mockResolvedValue({} as never)
  // Carries the real path through to the resolved URL (instead of one
  // constant for every file) so tests can assert each file landed under
  // the correct field with the correct storage-path convention, not just
  // that *a* URL came back.
  mockedGetDownloadURL.mockImplementation(async (fileRef) =>
    `https://storage.test/${(fileRef as { fullPath: string }).fullPath}`,
  )
})
afterEach(() => {
  server.resetHandlers()
})
afterAll(() => server.close())

function renderPage(branchId: string) {
  mockedUseAuth.mockReturnValue({
    user: { uid: 'firebase_doccenter_1' } as never,
    role: 'documentation_center',
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/centro/ordens-de-servico/nova?branchId=${branchId}`]}>
        <Routes>
          <Route path="/centro/ordens-de-servico/nova" element={<NewServiceOrderPage />} />
          <Route path="/centro/ordens-de-servico" element={<div>lista de ordens</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function makeFile(name: string) {
  return new File(['conteudo'], name, { type: 'application/octet-stream' })
}

async function selectOrthodontist(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByLabelText('Ortodontista'))
  await screen.findByText('Dra. Ana Souza (ana.souza@clinica.com.br)')
  await user.click(screen.getByText('Dra. Ana Souza (ana.souza@clinica.com.br)'))
}

describe('NewServiceOrderPage', () => {
  it('only lists orthodontists (user_type dentist) in the search-select, not every user', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await user.click(screen.getByLabelText('Ortodontista'))

    expect(await screen.findByText('Dra. Ana Souza (ana.souza@clinica.com.br)')).toBeInTheDocument()
    expect(screen.getByText('Dr. Bruno Lima (bruno.lima@clinica.com.br)')).toBeInTheDocument()
    expect(screen.queryByText(/Centro Exemplo/)).not.toBeInTheDocument()
  })

  it('shows a validation error when no orthodontist is selected on submit', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await waitFor(() => expect(screen.getByLabelText('Ortodontista')).not.toBeDisabled())
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('Selecione um ortodontista.')).toBeInTheDocument()
  })

  it('does not claim the branch has no credits while the branch list is still loading', async () => {
    let resolveBranches: () => void = () => {}
    // Signals once the handler is actually in flight and has captured the
    // real `resolveBranches` above — without it, calling `resolveBranches()`
    // right after `renderPage` races the async handler and can resolve a
    // stale no-op, leaving the query (and the test) hanging forever.
    const handlerReady = new Promise<void>((markReady) => {
      server.use(
        http.get('*/users/:firebaseId/branches', async () => {
          markReady()
          await new Promise<void>((resolve) => {
            resolveBranches = resolve
          })
          return HttpResponse.json([LOCAL_BRANCH])
        }),
      )
    })
    renderPage(LOCAL_BRANCH.id)

    expect(screen.queryByText('Sem créditos disponíveis nesta filial.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()

    await handlerReady
    resolveBranches()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enviar' })).toBeEnabled())
    expect(screen.queryByText('Sem créditos disponíveis nesta filial.')).not.toBeInTheDocument()
  })

  it('shows a distinct error message and disables submit when the branch fails to load', async () => {
    server.use(http.get('*/users/:firebaseId/branches', () => new HttpResponse(null, { status: 500 })))
    renderPage(LOCAL_BRANCH.id)

    expect(
      await screen.findByText('Não foi possível carregar os dados da filial.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Sem créditos disponíveis nesta filial.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()
  })

  it('shows an error message and disables submit when the orthodontists list fails to load', async () => {
    server.use(http.get('*/users', () => new HttpResponse(null, { status: 500 })))
    renderPage(LOCAL_BRANCH.id)

    expect(
      await screen.findByText('Não foi possível carregar a lista de ortodontistas.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()
  })

  it('creates the service order with the real request shape and returns to the list', async () => {
    const user = userEvent.setup()
    let capturedBody: { email?: string; service_order?: Record<string, unknown> } | null = null
    server.use(
      http.post('*/branches/:branchId/service_orders', async ({ request }) => {
        capturedBody = (await request.json()) as typeof capturedBody
        return HttpResponse.json(rawServiceOrder())
      }),
    )
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await user.type(screen.getByLabelText('Ordem de Serviço / Número / Registro'), 'OS-09999')
    await user.click(screen.getByRole('radio', { name: 'Orto-cirúrgico' }))
    await user.upload(
      screen.getByLabelText('Envio do escaneamento do arco superior'),
      makeFile('superior.stl'),
    )
    await user.upload(
      screen.getByLabelText('Envio do escaneamento do arco inferior'),
      makeFile('inferior.stl'),
    )
    await user.upload(
      screen.getByLabelText('Envio telerradiografia de perfil'),
      makeFile('perfil.jpg'),
    )

    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('lista de ordens')).toBeInTheDocument()

    expect(capturedBody).not.toBeNull()
    expect(capturedBody!.email).toBe('ana.souza@clinica.com.br')
    expect(capturedBody!.service_order).toMatchObject({
      order_number: 'OS-09999',
      patient_name: 'Dra. Ana Souza',
      dentition: 'permanent',
      opinion: 'ortho_surgical',
    })
    expect(capturedBody!.service_order).not.toHaveProperty('age')
    // Each field must be asserted against ITS OWN expected filename and the
    // shared branchId, so a field-swap or a missing branchId segment in the
    // storage path would make this test fail.
    expect(capturedBody!.service_order!.upper_arch).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/[0-9a-f-]{36}-superior\.stl$/,
    )
    expect(capturedBody!.service_order!.lower_arch).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/[0-9a-f-]{36}-inferior\.stl$/,
    )
    expect(capturedBody!.service_order!.profile_teleradiography).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/[0-9a-f-]{36}-perfil\.jpg$/,
    )
  })

  it('shows an inline error next to the orthodontist field when the orthodontist is not found', async () => {
    const user = userEvent.setup()
    server.use(
      http.post('*/branches/:branchId/service_orders', () =>
        HttpResponse.json({ error: 'orthodontist not found' }, { status: 404 }),
      ),
    )
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await user.type(screen.getByLabelText('Ordem de Serviço / Número / Registro'), 'OS-07777')
    await user.upload(
      screen.getByLabelText('Envio do escaneamento do arco superior'),
      makeFile('superior.stl'),
    )
    await user.upload(
      screen.getByLabelText('Envio do escaneamento do arco inferior'),
      makeFile('inferior.stl'),
    )
    await user.upload(
      screen.getByLabelText('Envio telerradiografia de perfil'),
      makeFile('perfil.jpg'),
    )

    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(
      await screen.findByText('Ortodontista não encontrado para este e-mail.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('lista de ordens')).not.toBeInTheDocument()
  })

  it('shows an error message and does not create the service order when a file upload fails', async () => {
    const user = userEvent.setup()
    mockedUploadBytes.mockRejectedValueOnce(new Error('network error'))
    let postCalled = false
    server.use(
      http.post('*/branches/:branchId/service_orders', () => {
        postCalled = true
        return HttpResponse.json(rawServiceOrder())
      }),
    )
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await user.type(screen.getByLabelText('Ordem de Serviço / Número / Registro'), 'OS-08888')
    await user.upload(
      screen.getByLabelText('Envio do escaneamento do arco superior'),
      makeFile('superior.stl'),
    )
    await user.upload(
      screen.getByLabelText('Envio do escaneamento do arco inferior'),
      makeFile('inferior.stl'),
    )
    await user.upload(
      screen.getByLabelText('Envio telerradiografia de perfil'),
      makeFile('perfil.jpg'),
    )

    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(
      await screen.findByText('Não foi possível enviar os arquivos. Tente novamente.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('lista de ordens')).not.toBeInTheDocument()
    expect(postCalled).toBe(false)
  })
})
```

Run: `npx vitest run src/pages/Centro/ServiceOrders/Nova/index.test.tsx`
Expected: FAIL — the page still has the two old free-text fields; `getByLabelText('Ortodontista')` doesn't exist yet.

- [ ] **Step 2: Rewire the page**

Replace the full contents of `src/pages/Centro/ServiceOrders/Nova/index.tsx`:

```tsx
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useAuth } from '@/hooks/auth'
import { branchHooks } from '@/shared/api/Branches'
import { useCreateServiceOrderByEmail } from '@/shared/api/RealServiceOrders'
import { useOrthodontistsQuery } from '@/shared/api/Users/useOrthodontistsQuery'
import { useFileUpload } from '@/hooks/useFileUpload'
import { ApiError } from '@/client/api'
import Button from '@/components/Button'
import Input from '@/components/Form/Input'
import SearchSelect from '@/components/Form/SearchSelect'
import type { RealUser } from '@/@types'

const newServiceOrderSchema = z.object({
  orthodontist: z.custom<RealUser>(
    (val) => val !== null && val !== undefined,
    'Selecione um ortodontista.',
  ),
  number: z.string().min(1, 'Informe o número da ordem de serviço.'),
  planningOpinion: z.enum(['orthodontic', 'ortho_surgical', 'orthopedic']),
  upperArchScan: z
    .instanceof(FileList)
    .refine((files) => files.length > 0, 'Envie o escaneamento do arco superior.'),
  lowerArchScan: z
    .instanceof(FileList)
    .refine((files) => files.length > 0, 'Envie o escaneamento do arco inferior.'),
  cephalometric: z
    .instanceof(FileList)
    .refine((files) => files.length > 0, 'Envie a telerradiografia de perfil.'),
})

type NewServiceOrderFormValues = z.infer<typeof newServiceOrderSchema>

export default function NewServiceOrderPage() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const branchId = searchParams.get('branchId') ?? ''

  const {
    data: branches,
    isLoading: isLoadingBranches,
    isError: isBranchesError,
  } = branchHooks.useList(user?.uid ? { firebaseId: user.uid } : undefined)
  const branch = branches?.find((b) => b.id === branchId)
  const hasCredits = (branch?.creditBalance ?? 0) > 0

  const {
    data: orthodontists,
    isLoading: isLoadingOrthodontists,
    isError: isOrthodontistsError,
  } = useOrthodontistsQuery()

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<NewServiceOrderFormValues>({
    resolver: zodResolver(newServiceOrderSchema),
    defaultValues: { planningOpinion: 'orthodontic' },
  })
  const upperArchUpload = useFileUpload()
  const lowerArchUpload = useFileUpload()
  const teleRxUpload = useFileUpload()
  const { mutate, isPending: isCreating, error: createError } = useCreateServiceOrderByEmail()
  const [uploadError, setUploadError] = useState(false)

  const orthodontistNotFound =
    createError instanceof ApiError && [404, 422].includes(createError.status)

  const isSubmitting =
    isCreating || upperArchUpload.isPending || lowerArchUpload.isPending || teleRxUpload.isPending
  const canSubmit =
    hasCredits && !isBranchesError && !isOrthodontistsError && !isLoadingOrthodontists

  async function onSubmit(values: NewServiceOrderFormValues) {
    setUploadError(false)

    let upperArchScan: string
    let lowerArchScan: string
    let cephalometric: string
    try {
      ;[upperArchScan, lowerArchScan, cephalometric] = await Promise.all([
        upperArchUpload.mutateAsync({
          file: values.upperArchScan[0],
          path: `service-orders/${branchId}/${crypto.randomUUID()}-${values.upperArchScan[0].name}`,
        }),
        lowerArchUpload.mutateAsync({
          file: values.lowerArchScan[0],
          path: `service-orders/${branchId}/${crypto.randomUUID()}-${values.lowerArchScan[0].name}`,
        }),
        teleRxUpload.mutateAsync({
          file: values.cephalometric[0],
          path: `service-orders/${branchId}/${crypto.randomUUID()}-${values.cephalometric[0].name}`,
        }),
      ])
    } catch {
      setUploadError(true)
      return
    }

    mutate(
      {
        branchId,
        orthodontistEmail: values.orthodontist.email,
        orderNumber: values.number,
        // This app never collects or displays a real patient name (LGPD) —
        // the selected orthodontist's own name satisfies the backend's
        // required field without ever handling real patient data.
        patientName: values.orthodontist.name,
        dentition: 'permanent',
        opinion: values.planningOpinion,
        upperArch: upperArchScan,
        lowerArch: lowerArchScan,
        profileTeleradiography: cephalometric,
      },
      { onSuccess: () => navigate(`/centro/ordens-de-servico?branchId=${branchId}`) },
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
          Assistente Automático - Perfil centro de documentação
        </h1>
        <p className="text-sm text-gray-600 dark:text-gray-400">{branch?.name}</p>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Para cada nova solicitação será consumido 1 crédito.
        </p>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="flex flex-col gap-6 rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800"
      >
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          Nova Solicitação
        </h2>

        <Controller
          name="orthodontist"
          control={control}
          render={({ field }) => (
            <SearchSelect<RealUser>
              label="Ortodontista"
              options={orthodontists ?? []}
              isLoading={isLoadingOrthodontists}
              getOptionKey={(o) => o.id}
              getOptionLabel={(o) => `${o.name} (${o.email})`}
              getOptionSearchText={(o) => `${o.name} ${o.email}`}
              value={field.value ?? null}
              onChange={field.onChange}
              error={
                errors.orthodontist?.message ??
                (orthodontistNotFound ? 'Ortodontista não encontrado para este e-mail.' : undefined)
              }
            />
          )}
        />

        <Input
          label="Ordem de Serviço / Número / Registro"
          {...register('number')}
          error={errors.number?.message}
        />

        {/* Deliberately NOT registered with React Hook Form / Zod: only "Permanente"
            is selectable today, so `dentition` is hardcoded in onSubmit. When "Mista"
            and "Decídua" ship, register this field with RHF and add it to the Zod
            schema instead of hardcoding the value in the submit payload. */}
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-gray-700 dark:text-gray-300">
            Dentição
          </legend>
          <div className="flex flex-wrap gap-4 text-sm text-gray-700 dark:text-gray-300">
            <label className="flex items-center gap-2">
              <input type="radio" name="dentition" value="permanente" defaultChecked />
              Permanente
            </label>
            <label className="flex items-center gap-2 text-gray-400 dark:text-gray-500">
              <input type="radio" name="dentition" value="mista" disabled />
              Mista <span className="text-xs">(Em Breve)</span>
            </label>
            <label className="flex items-center gap-2 text-gray-400 dark:text-gray-500">
              <input type="radio" name="dentition" value="decidua" disabled />
              Decídua <span className="text-xs">(Em Breve)</span>
            </label>
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-gray-700 dark:text-gray-300">
            Selecione a opção de opinião de planejamento desejada
            <span className="ml-1 text-xs text-gray-500 dark:text-gray-400">
              (apenas pacientes na dentição permanente completa)
            </span>
          </legend>
          <div className="flex flex-wrap gap-4 text-sm text-gray-700 dark:text-gray-300">
            <label className="flex items-center gap-2">
              <input type="radio" value="orthodontic" {...register('planningOpinion')} />
              Ortodôntico
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" value="ortho_surgical" {...register('planningOpinion')} />
              Orto-cirúrgico
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" value="orthopedic" {...register('planningOpinion')} />
              Ortopédico
            </label>
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="upperArchScan"
              className="text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Envio do escaneamento do arco superior
            </label>
            <input id="upperArchScan" type="file" {...register('upperArchScan')} />
            {errors.upperArchScan && (
              <p className="text-xs text-red-500">{errors.upperArchScan.message}</p>
            )}
          </div>
          <div className="flex flex-col gap-1">
            <label
              htmlFor="lowerArchScan"
              className="text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Envio do escaneamento do arco inferior
            </label>
            <input id="lowerArchScan" type="file" {...register('lowerArchScan')} />
            {errors.lowerArchScan && (
              <p className="text-xs text-red-500">{errors.lowerArchScan.message}</p>
            )}
          </div>
          <div className="flex flex-col gap-1">
            <label
              htmlFor="cephalometric"
              className="text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Envio telerradiografia de perfil
            </label>
            <input id="cephalometric" type="file" {...register('cephalometric')} />
            {errors.cephalometric && (
              <p className="text-xs text-red-500">{errors.cephalometric.message}</p>
            )}
          </div>
        </div>

        {isBranchesError && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Não foi possível carregar os dados da filial.
          </p>
        )}
        {isOrthodontistsError && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Não foi possível carregar a lista de ortodontistas.
          </p>
        )}
        {/* Only claim "no credits" once the branch list has actually resolved —
            `branches` is undefined on first render, which would otherwise show a
            false zero-balance error during the loading window. */}
        {!isBranchesError && !isLoadingBranches && !hasCredits && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Sem créditos disponíveis nesta filial.
          </p>
        )}
        {uploadError && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Não foi possível enviar os arquivos. Tente novamente.
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button type="submit" disabled={!canSubmit} isLoading={isSubmitting}>
            {isSubmitting ? 'Enviando...' : 'Enviar'}
          </Button>
        </div>
      </form>
    </div>
  )
}
```

- [ ] **Step 3: Run the test file**

Run: `npx vitest run src/pages/Centro/ServiceOrders/Nova/index.test.tsx`
Expected: PASS (8 tests).

- [ ] **Step 4: Full verification**

Run: `npx tsc -b && npx eslint . && npx vitest run`
Expected: typecheck clean, lint clean, full suite green.

- [ ] **Step 5: Commit**

```bash
git add src/pages/Centro/ServiceOrders/Nova/index.tsx src/pages/Centro/ServiceOrders/Nova/index.test.tsx
git commit -m "feat: wire Centro's New Service Order page to the orthodontist search-select"
```
