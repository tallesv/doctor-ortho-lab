# Branches Backend Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the mocked Branches domain with the real Rails backend, while Service Orders stays mocked and the temporary role mock keeps working unchanged.

**Architecture:** `createResourceHooks` gains three opt-in, backward-compatible capabilities (Rails-wrapped request bodies, snake_case↔camelCase transform, a distinct "shallow nesting" path for list/create) used only by domains that configure them — every currently-shipped consumer (`serviceOrderHooks`) is byte-for-byte unaffected since it configures none of them. `branchHooks` becomes the first real consumer of all three. Because removing the Branches mock handlers means every current caller of `branchHooks` (not just the Branches page itself) starts hitting the real network, this plan also fixes the two Service Orders pages that read branch data — touching only their `branchHooks` call sites, nothing about their own (still-mocked) Service Orders logic.

**Tech Stack:** React + TypeScript, TanStack Query, MSW (for the domains that stay mocked), Vitest + React Testing Library, real `fetch` mocking (for the domain going live).

## Global Constraints

- All UI text is Brazilian Portuguese (pt-BR).
- Every currently-passing test for `serviceOrderHooks` and the generic `widgetHooks` in `createResourceHooks.test.tsx` must keep passing unmodified — proof that the factory changes are backward compatible.
- The real backend's confirmed base URL is `http://localhost:3001` (no `/api` prefix).
- Credit balance is frontend-only and decorative: every `Branch` gets a fixed `creditBalance` of `100`, never fetched from or sent to the API. `documentationCenterName` is a fixed empty string, also never fetched or sent — both are stand-ins pending a future Service Orders integration pass, not part of this plan.
- Every task must leave `npm run build` (tsc), `npm test`, and `npm run lint` green before its commit.

---

### Task 1: Extend `createResourceHooks` with Rails conventions (backward compatible)

**Files:**
- Create: `src/shared/api/caseTransform.ts`
- Test: `src/shared/api/caseTransform.test.ts`
- Modify: `src/shared/api/createResourceHooks.ts`
- Modify: `src/shared/api/createResourceHooks.test.tsx`

**Interfaces:**
- Produces: `keysToCamelCase<T>(value: unknown): T` and `keysToSnakeCase(value: unknown): unknown` from `src/shared/api/caseTransform.ts`. `createResourceHooks`'s `ResourceHooksOptions` gains two new optional fields: `paramKey?: string` (Rails strong-params wrap key; its presence also turns on the case transform in both directions) and `collectionPath?: string` (a `{name}`-templated path used by `useList`/`useCreate` only — `useGet`/`useUpdate`/`useDelete` always stay at the flat `/${resource}/{id}` path). Task 2 consumes both by configuring `branchHooks`.

- [ ] **Step 1: Write the failing `caseTransform` tests**

Create `src/shared/api/caseTransform.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { keysToCamelCase, keysToSnakeCase } from './caseTransform'

describe('keysToCamelCase', () => {
  it('converts snake_case keys to camelCase', () => {
    expect(keysToCamelCase({ documentation_center_id: '4', created_at: '2026-01-01' })).toEqual({
      documentationCenterId: '4',
      createdAt: '2026-01-01',
    })
  })

  it('stringifies numeric id-like fields (id, and keys ending in Id)', () => {
    expect(keysToCamelCase({ id: 3, branch_id: 7, name: 'x' })).toEqual({
      id: '3',
      branchId: '7',
      name: 'x',
    })
  })

  it('recurses into nested objects', () => {
    expect(
      keysToCamelCase({
        id: 3,
        branch: { id: 5, documentation_center_id: 4, name: 'Filial' },
      }),
    ).toEqual({
      id: '3',
      branch: { id: '5', documentationCenterId: '4', name: 'Filial' },
    })
  })

  it('recurses into arrays', () => {
    expect(keysToCamelCase([{ order_number: 'OS-1' }, { order_number: 'OS-2' }])).toEqual([
      { orderNumber: 'OS-1' },
      { orderNumber: 'OS-2' },
    ])
  })

  it('is a no-op on already-camelCase keys (safe if ever applied to already-transformed data)', () => {
    expect(keysToCamelCase({ branchId: 'abc', name: 'x' })).toEqual({ branchId: 'abc', name: 'x' })
  })

  it('leaves non-id numeric fields untouched', () => {
    expect(keysToCamelCase({ age: 14 })).toEqual({ age: 14 })
  })

  it('leaves null and primitive values untouched', () => {
    expect(keysToCamelCase(null)).toBeNull()
    expect(keysToCamelCase('plain string')).toBe('plain string')
  })
})

describe('keysToSnakeCase', () => {
  it('converts camelCase keys to snake_case', () => {
    expect(keysToSnakeCase({ documentationCenterId: '4', createdAt: '2026-01-01' })).toEqual({
      documentation_center_id: '4',
      created_at: '2026-01-01',
    })
  })

  it('does not convert id-valued fields back to numbers', () => {
    expect(keysToSnakeCase({ branchId: '7' })).toEqual({ branch_id: '7' })
  })

  it('recurses into nested objects and arrays', () => {
    expect(keysToSnakeCase({ items: [{ orderNumber: 'OS-1' }] })).toEqual({
      items: [{ order_number: 'OS-1' }],
    })
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/shared/api/caseTransform.test.ts`
Expected: FAIL — the module doesn't exist yet.

- [ ] **Step 3: Implement `caseTransform.ts`**

Create `src/shared/api/caseTransform.ts`:

```ts
function snakeToCamel(key: string): string {
  return key.replace(/_([a-z0-9])/g, (_, char: string) => char.toUpperCase())
}

function camelToSnake(key: string): string {
  return key.replace(/[A-Z]/g, (char) => `_${char.toLowerCase()}`)
}

function isIdKey(camelKey: string): boolean {
  return camelKey === 'id' || camelKey.endsWith('Id')
}

function transformDeep(
  value: unknown,
  convertKey: (key: string) => string,
  normalizeIds: boolean,
): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => transformDeep(item, convertKey, normalizeIds))
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, val]) => {
        const newKey = convertKey(key)
        const newVal = transformDeep(val, convertKey, normalizeIds)
        // Rails always returns integer primary/foreign keys; this app's
        // established convention is string ids everywhere (route params,
        // object keys, comparisons) — normalize once, here, at the boundary.
        const normalized =
          normalizeIds && isIdKey(newKey) && typeof newVal === 'number' ? String(newVal) : newVal
        return [newKey, normalized]
      }),
    )
  }
  return value
}

export function keysToCamelCase<T>(value: unknown): T {
  return transformDeep(value, snakeToCamel, true) as T
}

export function keysToSnakeCase(value: unknown): unknown {
  return transformDeep(value, camelToSnake, false)
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/shared/api/caseTransform.test.ts`
Expected: PASS, all 10 tests.

- [ ] **Step 5: Write the failing `createResourceHooks` tests for the new options**

In `src/shared/api/createResourceHooks.test.tsx`, add this new `describe` block at the end of the file, after the existing `'createResourceHooks — generalizes to a Service Orders-shaped resource'` block. It needs no new imports — `renderHook`, `waitFor`, `http`, `HttpResponse`, `setupServer`, `beforeAll`, `afterEach`, and `afterAll` are all already imported and used by the existing blocks in this file:

```tsx
describe('createResourceHooks — real-backend shape (paramKey + collectionPath)', () => {
  interface Item {
    id: string
    parentId: string
    label: string
  }
  interface CreateItemInput {
    scopeId: string
    label: string
  }

  const itemHooks = createResourceHooks<Item, CreateItemInput>('items', {
    entityLabel: 'Item',
    paramKey: 'item',
    collectionPath: '/scopes/{scopeId}/items',
  })

  const realBackendServer = setupServer(
    http.get('*/scopes/:scopeId/items', ({ params }) =>
      HttpResponse.json([
        { id: 1, parent_id: Number(params.scopeId), label: 'First' },
        { id: 2, parent_id: Number(params.scopeId), label: 'Second' },
      ]),
    ),
    http.post('*/scopes/:scopeId/items', async ({ request, params }) => {
      const body = (await request.json()) as { item: { label: string } }
      return HttpResponse.json(
        { id: 9, parent_id: Number(params.scopeId), label: body.item.label },
        { status: 201 },
      )
    }),
  )

  beforeAll(() => realBackendServer.listen({ onUnhandledRequest: 'error' }))
  afterEach(() => realBackendServer.resetHandlers())
  afterAll(() => realBackendServer.close())

  it('useList substitutes {scopeId} into the collection path and camelCases + stringifies id fields in the response', async () => {
    const { result } = renderHook(() => itemHooks.useList({ scopeId: '42' }), {
      wrapper: createWrapper(),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data).toEqual([
      { id: '1', parentId: '42', label: 'First' },
      { id: '2', parentId: '42', label: 'Second' },
    ])
  })

  it('useCreate wraps the body under paramKey in snake_case, and strips path-only fields (scopeId) from it', async () => {
    let capturedBody: unknown
    realBackendServer.use(
      http.post('*/scopes/:scopeId/items', async ({ request }) => {
        capturedBody = await request.json()
        return HttpResponse.json({ id: 9, parent_id: 42, label: 'New Item' }, { status: 201 })
      }),
    )

    const { result } = renderHook(() => itemHooks.useCreate(), { wrapper: createWrapper() })

    result.current.mutate({ scopeId: '42', label: 'New Item' })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(capturedBody).toEqual({ item: { label: 'New Item' } })
    expect(result.current.data).toEqual({ id: '9', parentId: '42', label: 'New Item' })
  })
})
```

- [ ] **Step 6: Run the tests to verify they fail**

Run: `npx vitest run src/shared/api/createResourceHooks.test.tsx`
Expected: FAIL — `paramKey`/`collectionPath` aren't recognized options yet, so the new tests hit the wrong (flat, unwrapped, untransformed) URLs and bodies.

- [ ] **Step 7: Implement the factory extension**

Replace the contents of `src/shared/api/createResourceHooks.ts`:

```ts
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api } from '@/client/api'
import { keysToCamelCase, keysToSnakeCase } from './caseTransform'

interface ResourceHooksOptions {
  entityLabel: string
  /**
   * When set, useCreate/useUpdate wrap the request body under this key
   * (Rails strong-params convention, e.g. `{ branch: { name } }`), and every
   * request/response passes through a snake_case <-> camelCase transform.
   * Domains that omit this keep today's unwrapped, untransformed behavior —
   * required for the still-mocked resources this factory also serves.
   */
  paramKey?: string
  /**
   * Overrides the flat `/${resource}` path for useList/useCreate only —
   * get/update/delete always stay flat at `/${resource}/{id}`, matching this
   * backend's shallow-nesting convention. `{name}` placeholders are filled
   * from the object passed to useList/useCreate and removed from the query
   * string / request body before sending.
   */
  collectionPath?: string
}

function buildQueryString(params?: Record<string, unknown>): string {
  if (!params) return ''
  const entries = Object.entries(params).filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string',
  )
  if (entries.length === 0) return ''
  return `?${new URLSearchParams(entries).toString()}`
}

/**
 * Fills `{name}` placeholders in `template` from `source`, returning the
 * built path plus a shallow copy of `source` with the consumed keys removed
 * — the caller sends what's left as the query string (useList) or request
 * body (useCreate).
 */
function fillPathTemplate(
  template: string,
  source: Record<string, unknown>,
): { path: string; rest: Record<string, unknown> } {
  const rest = { ...source }
  const path = template.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = rest[key]
    delete rest[key]
    return typeof value === 'string' ? value : ''
  })
  return { path, rest }
}

export function createResourceHooks<
  T extends { id: string },
  TCreateInput = Partial<T>,
  TUpdateInput = Partial<TCreateInput>,
>(resource: string, options: ResourceHooksOptions) {
  const keys = {
    all: [resource] as const,
    list: (params?: Record<string, string | undefined>) => [resource, 'list', params] as const,
    detail: (id: string) => [resource, 'detail', id] as const,
  }

  function useList(
    params?: Record<string, string | undefined>,
    queryOptions?: { enabled?: boolean },
  ) {
    return useQuery({
      queryKey: keys.list(params),
      queryFn: async () => {
        const { path, rest } = options.collectionPath
          ? fillPathTemplate(options.collectionPath, params ?? {})
          : { path: `/${resource}`, rest: (params ?? {}) as Record<string, unknown> }
        const data = await api<unknown>(`${path}${buildQueryString(rest)}`)
        return (options.paramKey ? keysToCamelCase<T[]>(data) : data) as T[]
      },
      enabled: queryOptions?.enabled,
    })
  }

  function useGet(id: string) {
    return useQuery({
      queryKey: keys.detail(id),
      queryFn: async () => {
        const data = await api<unknown>(`/${resource}/${id}`)
        return (options.paramKey ? keysToCamelCase<T>(data) : data) as T
      },
      enabled: Boolean(id),
    })
  }

  function useCreate() {
    const queryClient = useQueryClient()
    return useMutation({
      mutationFn: async (input: TCreateInput) => {
        const { path, rest } = options.collectionPath
          ? fillPathTemplate(options.collectionPath, input as Record<string, unknown>)
          : { path: `/${resource}`, rest: input as Record<string, unknown> }
        const body = options.paramKey ? { [options.paramKey]: keysToSnakeCase(rest) } : rest
        const data = await api<unknown>(path, { method: 'POST', body: JSON.stringify(body) })
        return (options.paramKey ? keysToCamelCase<T>(data) : data) as T
      },
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: keys.all })
        toast.success(`Cadastro de ${options.entityLabel.toLowerCase()} realizado com sucesso.`)
      },
      onError: () => {
        toast.error(`Não foi possível cadastrar ${options.entityLabel.toLowerCase()}.`)
      },
    })
  }

  function useUpdate() {
    const queryClient = useQueryClient()
    return useMutation({
      mutationFn: async ({ id, input }: { id: string; input: TUpdateInput }) => {
        const body = options.paramKey ? { [options.paramKey]: keysToSnakeCase(input) } : input
        const data = await api<unknown>(`/${resource}/${id}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        })
        return (options.paramKey ? keysToCamelCase<T>(data) : data) as T
      },
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: keys.all })
        toast.success(`Atualização de ${options.entityLabel.toLowerCase()} realizada com sucesso.`)
      },
      onError: () => {
        toast.error(`Não foi possível atualizar ${options.entityLabel.toLowerCase()}.`)
      },
    })
  }

  function useDelete() {
    const queryClient = useQueryClient()
    return useMutation({
      mutationFn: (id: string) => api<void>(`/${resource}/${id}`, { method: 'DELETE' }),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: keys.all })
        toast.success(`Remoção de ${options.entityLabel.toLowerCase()} realizada com sucesso.`)
      },
      onError: () => {
        toast.error(`Não foi possível remover ${options.entityLabel.toLowerCase()}.`)
      },
    })
  }

  return { keys, useList, useGet, useCreate, useUpdate, useDelete }
}
```

Note: this also renames `useList`'s second parameter from `options` to `queryOptions` (previously shadowing the outer `createResourceHooks(resource, options)` parameter — a Minor finding parked from an earlier review, fixed here as a natural side effect of touching this exact code).

- [ ] **Step 8: Run the tests to verify they pass**

Run: `npx vitest run src/shared/api/createResourceHooks.test.tsx`
Expected: PASS, all tests — including the two new ones AND every pre-existing test (`widgetHooks`'s 3 tests, the ServiceOrders-shaped block's 2 tests) unchanged.

- [ ] **Step 9: Run the full suite, build, and lint**

Run: `npm test -- --run`
Expected: PASS, all files — confirming `serviceOrderHooks` (which configures neither `paramKey` nor `collectionPath`) and every page that uses it are completely unaffected.

Run: `npm run build`
Expected: PASS.

Run: `npm run lint`
Expected: PASS, 0 warnings.

- [ ] **Step 10: Commit**

```bash
git add src/shared/api/caseTransform.ts src/shared/api/caseTransform.test.ts src/shared/api/createResourceHooks.ts src/shared/api/createResourceHooks.test.tsx
git commit -m "feat: extend createResourceHooks with Rails param wrapping, case transform, and shallow nesting"
```

---

### Task 2: Migrate Branches to the real API (and fix its ripple into Service Orders)

This task is intentionally not split further: the moment `branchHooks` is reconfigured to hit the real endpoints, every existing caller of `branchHooks.useList()` — not just the Branches page — starts building a URL from a `firebaseId` that isn't being passed yet. Splitting this into separate tasks would leave the build red in between them, violating this plan's global constraint. Everything here lands together.

**Files:**
- Modify: `src/@types/Branch.ts`
- Modify: `src/shared/api/Branches/index.ts`
- Modify: `src/pages/Centro/Branches/index.tsx`
- Modify: `src/pages/Centro/Branches/NewBranchModal.tsx`
- Modify: `src/pages/Centro/Branches/index.test.tsx`
- Modify: `src/pages/Centro/ServiceOrders/index.tsx`
- Modify: `src/pages/Centro/ServiceOrders/index.test.tsx`
- Modify: `src/pages/Centro/ServiceOrders/Nova/index.tsx`
- Modify: `src/pages/Centro/ServiceOrders/Nova/index.test.tsx`
- Modify: `src/mocks/handlers/serviceOrders.ts`
- Modify: `src/mocks/handlers/index.ts`
- Modify: `.env.example`
- Delete: `src/mocks/handlers/branches.ts`
- Delete: `src/mocks/data/branches.ts`

**Interfaces:**
- Consumes: `createResourceHooks` with `paramKey`/`collectionPath` from Task 1.
- Produces: `branchHooks` (from `src/shared/api/Branches/index.ts`) keeps its existing shape (`useList`, `useGet`, `useCreate`, `useUpdate`, `useDelete`) — `useList(params?: { firebaseId?: string })` and `useCreate()`'s `mutate({ firebaseId, name })` are the only call-site changes. Also exports `STUB_CREDIT_BALANCE = 100` for tests to reference instead of a magic number.

- [ ] **Step 1: Update the `Branch` type**

Replace the contents of `src/@types/Branch.ts`:

```ts
export interface Branch {
  id: string
  documentationCenterId: string
  name: string
  createdAt: string
  // Client-side-only stubs — the real API returns neither field. Kept on
  // the type (rather than removed) so Service Orders' still-mocked pages,
  // which read both, keep compiling and working unchanged until that
  // domain's own backend integration resolves them for real.
  documentationCenterName: string
  creditBalance: number
}

export interface CreateBranchInput {
  firebaseId: string
  name: string
}
```

- [ ] **Step 2: Update `branchHooks`**

Replace the contents of `src/shared/api/Branches/index.ts`:

```ts
import { createResourceHooks } from '@/shared/api/createResourceHooks'
import type { Branch, CreateBranchInput } from '@/@types'

const baseBranchHooks = createResourceHooks<Branch, CreateBranchInput>('branches', {
  entityLabel: 'Filial',
  paramKey: 'branch',
  collectionPath: '/users/{firebaseId}/branches',
})

// TEMPORARY: matches the two stub fields documented on the Branch type
// itself (src/@types/Branch.ts) — the real API returns neither. Exported so
// tests can assert against this value instead of a magic number.
export const STUB_CREDIT_BALANCE = 100

function withStubFields(branch: Branch): Branch {
  return { ...branch, documentationCenterName: '', creditBalance: STUB_CREDIT_BALANCE }
}

export const branchHooks = {
  ...baseBranchHooks,
  useList(...args: Parameters<typeof baseBranchHooks.useList>) {
    const query = baseBranchHooks.useList(...args)
    return { ...query, data: query.data?.map(withStubFields) }
  },
}
```

- [ ] **Step 3: Update the Branches list page**

Replace the contents of `src/pages/Centro/Branches/index.tsx`:

```tsx
import { useState } from 'react'
import { useAuth } from '@/hooks/auth'
import { branchHooks } from '@/shared/api/Branches'
import Button from '@/components/Button'
import NewBranchModal from './NewBranchModal'

export default function CentroBranchesPage() {
  const { user } = useAuth()
  const [isModalOpen, setModalOpen] = useState(false)
  const {
    data: branches,
    isLoading,
    isError,
  } = branchHooks.useList(user?.uid ? { firebaseId: user.uid } : undefined)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Filiais</h1>
        <Button type="button" onClick={() => setModalOpen(true)}>
          + Filial
        </Button>
      </div>

      <div className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 dark:bg-gray-800">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300">
                Nome
              </th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={1} className="px-4 py-6 text-center text-gray-500 dark:text-gray-400">
                  Carregando...
                </td>
              </tr>
            )}
            {!isLoading && isError && (
              <tr>
                <td colSpan={1} className="px-4 py-6 text-center text-red-600 dark:text-red-400">
                  Não foi possível carregar as filiais.
                </td>
              </tr>
            )}
            {!isLoading && !isError && branches?.length === 0 && (
              <tr>
                <td colSpan={1} className="px-4 py-6 text-center text-gray-500 dark:text-gray-400">
                  Nenhuma filial cadastrada.
                </td>
              </tr>
            )}
            {branches?.map((branch) => (
              <tr key={branch.id} className="border-t border-gray-200 dark:border-gray-700">
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">{branch.name}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <NewBranchModal open={isModalOpen} onClose={() => setModalOpen(false)} />
    </div>
  )
}
```

- [ ] **Step 4: Update `NewBranchModal`**

Replace the contents of `src/pages/Centro/Branches/NewBranchModal.tsx`:

```tsx
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import Modal from '@/components/Modal'
import Input from '@/components/Form/Input'
import Button from '@/components/Button'
import { useAuth } from '@/hooks/auth'
import { branchHooks } from '@/shared/api/Branches'

const branchSchema = z.object({
  name: z.string().min(1, 'Informe o nome da filial.'),
})

type BranchFormValues = z.infer<typeof branchSchema>

interface NewBranchModalProps {
  open: boolean
  onClose: () => void
}

export default function NewBranchModal({ open, onClose }: NewBranchModalProps) {
  const { user } = useAuth()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<BranchFormValues>({ resolver: zodResolver(branchSchema) })
  const { mutate, isPending } = branchHooks.useCreate()

  function handleClose() {
    reset()
    onClose()
  }

  function onSubmit(values: BranchFormValues) {
    mutate({ firebaseId: user?.uid ?? '', name: values.name }, { onSuccess: handleClose })
  }

  return (
    <Modal open={open} onClose={handleClose} title="Nova Filial">
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <Input label="Nome da filial" {...register('name')} error={errors.name?.message} />
        <Button type="submit" isLoading={isPending} className="mt-2">
          {isPending ? 'Salvando...' : 'Salvar'}
        </Button>
      </form>
    </Modal>
  )
}
```

- [ ] **Step 5: Rewrite the Branches test file against real `fetch`, not MSW**

Replace the contents of `src/pages/Centro/Branches/index.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import CentroBranchesPage from './index'
import { useAuth } from '@/hooks/auth'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function renderPage() {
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
      <CentroBranchesPage />
    </QueryClientProvider>,
  )
}

const RAW_BRANCHES = [
  {
    id: 3,
    documentation_center_id: 4,
    name: 'Filial Paulista',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 5,
    documentation_center_id: 4,
    name: 'Filial Moema',
    created_at: '2026-02-01T00:00:00.000Z',
    updated_at: '2026-02-01T00:00:00.000Z',
  },
]

describe('CentroBranchesPage', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  it('fetches from /users/:firebaseId/branches and renders the fetched branches', async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse(RAW_BRANCHES))
    renderPage()

    await waitFor(() => expect(screen.getByText('Filial Paulista')).toBeInTheDocument())
    expect(screen.getByText('Filial Moema')).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/users/firebase_doccenter_1/branches'),
      expect.anything(),
    )
  })

  it('shows the loading state while the list is in flight', async () => {
    let resolveFetch: (value: Response) => void = () => {}
    vi.mocked(fetch).mockReturnValue(
      new Promise((resolve) => {
        resolveFetch = resolve
      }),
    )
    renderPage()

    expect(screen.getByText('Carregando...')).toBeInTheDocument()

    resolveFetch(jsonResponse(RAW_BRANCHES))
    await waitFor(() => expect(screen.getByText('Filial Paulista')).toBeInTheDocument())
    expect(screen.queryByText('Carregando...')).not.toBeInTheDocument()
  })

  it('shows the empty state when the center has no branches', async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse([]))
    renderPage()

    expect(await screen.findByText('Nenhuma filial cadastrada.')).toBeInTheDocument()
  })

  it('shows an error message when the list request fails', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 500 }))
    renderPage()

    expect(await screen.findByText('Não foi possível carregar as filiais.')).toBeInTheDocument()
  })

  it('opens the modal and shows a validation error on empty submit', async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockResolvedValue(jsonResponse([]))
    renderPage()

    await user.click(screen.getByRole('button', { name: '+ Filial' }))
    expect(screen.getByRole('dialog', { name: 'Nova Filial' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(await screen.findByText('Informe o nome da filial.')).toBeInTheDocument()
  })

  it('clears the form when the modal is closed and reopened', async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockResolvedValue(jsonResponse([]))
    renderPage()

    await user.click(screen.getByRole('button', { name: '+ Filial' }))
    await user.type(screen.getByLabelText('Nome da filial'), 'Unidade Norte')

    await user.click(screen.getByRole('button', { name: 'Fechar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: '+ Filial' }))

    expect(screen.getByLabelText('Nome da filial')).toHaveValue('')
  })

  it('creates a branch with a wrapped, snake_case body against /users/:firebaseId/branches, and shows it in the list', async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockResolvedValue(jsonResponse([]))
    renderPage()

    await waitFor(() => expect(screen.getByText('Nenhuma filial cadastrada.')).toBeInTheDocument())

    const createdBranch = {
      id: 9,
      documentation_center_id: 4,
      name: 'Unidade Leste',
      created_at: '2026-03-01T00:00:00.000Z',
      updated_at: '2026-03-01T00:00:00.000Z',
    }
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(createdBranch, 201))
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse([...RAW_BRANCHES, createdBranch]))

    await user.click(screen.getByRole('button', { name: '+ Filial' }))
    await user.type(screen.getByLabelText('Nome da filial'), 'Unidade Leste')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByText('Unidade Leste')).toBeInTheDocument()

    const createCall = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === 'POST')
    expect(createCall?.[0]).toContain('/users/firebase_doccenter_1/branches')
    expect(JSON.parse(createCall![1]!.body as string)).toEqual({ branch: { name: 'Unidade Leste' } })
  })
})
```

- [ ] **Step 6: Run the Branches test file to verify it passes**

Note on ordering: unlike this plan's other tasks, Steps 1-4 (type, hooks, page, modal) were written ahead of the test rewrite in Step 5, rather than test-first — the page markup and the test's assertions are tightly coupled enough that writing them in the usual red-green order would mean transcribing the same page structure twice. Steps 1-5 land together; this step is the first point they're actually run.

Run: `npx vitest run src/pages/Centro/Branches/index.test.tsx`
Expected: PASS, all 7 tests.

- [ ] **Step 7: Fix the `branchHooks` call sites in Service Orders' pages**

In `src/pages/Centro/ServiceOrders/index.tsx`, add the `useAuth` import and pass `firebaseId`:

```tsx
import type { ChangeEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAuth } from '@/hooks/auth'
import { branchHooks } from '@/shared/api/Branches'
import { serviceOrderHooks } from '@/shared/api/ServiceOrders'
import { getCenterStatusLabel } from '@/utils/serviceOrderStatus'

export default function CentroServiceOrdersPage() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const { data: branches } = branchHooks.useList(user?.uid ? { firebaseId: user.uid } : undefined)
```

(The rest of the file is unchanged — only the two lines above, replacing the existing `const [searchParams, setSearchParams] = useSearchParams()` / `const { data: branches } = branchHooks.useList()` pair.)

In `src/pages/Centro/ServiceOrders/Nova/index.tsx`, add the same import and pass `firebaseId`:

```tsx
import { useNavigate, useSearchParams } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useAuth } from '@/hooks/auth'
import { branchHooks } from '@/shared/api/Branches'
import { serviceOrderHooks } from '@/shared/api/ServiceOrders'
import Button from '@/components/Button'
import Input from '@/components/Form/Input'
```

```tsx
export default function NewServiceOrderPage() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const branchId = searchParams.get('branchId') ?? ''

  const { data: branches, isLoading: isLoadingBranches } = branchHooks.useList(
    user?.uid ? { firebaseId: user.uid } : undefined,
  )
```

(Only the `import`/component-top lines change — everything below `const branch = branches?.find(...)` in both files stays exactly as it is today.)

- [ ] **Step 8: Update the Service Orders test files' branch mocking**

`src/pages/Centro/ServiceOrders/index.test.tsx` currently imports `branchesHandlers`/`branchesFixture` from the shared mock files being deleted in Step 10. Replace the top of `src/pages/Centro/ServiceOrders/index.test.tsx` (imports through the `afterAll` block) with:

```tsx
import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import CentroServiceOrdersPage from './index'
import { useAuth } from '@/hooks/auth'
import { serviceOrdersHandlers } from '@/mocks/handlers/serviceOrders'
import { serviceOrdersFixture, resetServiceOrdersFixture } from '@/mocks/data/serviceOrders'
import { STUB_CREDIT_BALANCE } from '@/shared/api/Branches'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

// Local, file-scoped branch fixture — the shared Branches mock was removed
// once that domain started hitting the real backend. Ids match the branchId
// values already seeded on serviceOrdersFixture (unchanged, still mocked).
const LOCAL_BRANCHES = [
  { id: 'branch-1', documentation_center_id: 'center-1', name: 'Unidade Matriz' },
  { id: 'branch-2', documentation_center_id: 'center-1', name: 'Unidade Sul' },
]

const server = setupServer(
  http.get('*/users/:firebaseId/branches', () => HttpResponse.json(LOCAL_BRANCHES)),
  ...serviceOrdersHandlers,
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  resetServiceOrdersFixture()
})
afterAll(() => server.close())

function renderPage(initialPath = '/centro/ordens-de-servico') {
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
      <MemoryRouter initialEntries={[initialPath]}>
        <CentroServiceOrdersPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
```

Then, within the `describe('CentroServiceOrdersPage', ...)` block, update the two tests that reference `branchesFixture`:

```tsx
  it('defaults to the first branch and lists only its service orders', async () => {
    renderPage()

    const firstBranchOrder = serviceOrdersFixture.find(
      (os) => os.branchId === LOCAL_BRANCHES[0].id,
    )!
    await waitFor(() => expect(screen.getByText(firstBranchOrder.number)).toBeInTheDocument())

    const otherBranchOrder = serviceOrdersFixture.find(
      (os) => os.branchId !== LOCAL_BRANCHES[0].id,
    )
    if (otherBranchOrder) {
      expect(screen.queryByText(otherBranchOrder.number)).not.toBeInTheDocument()
    }
  })

  it('shows the credits available for the selected branch', async () => {
    renderPage()

    await waitFor(() =>
      expect(screen.getByText(String(STUB_CREDIT_BALANCE))).toBeInTheDocument(),
    )
  })
```

Replace the remaining three tests in the same `describe` block:

```tsx
  it('shows a "Não visualizado" badge for orders admin has changed', async () => {
    renderPage()

    const changed = serviceOrdersFixture.find(
      (os) => os.branchId === LOCAL_BRANCHES[0].id && os.adminChanged,
    )
    if (!changed) throw new Error('fixture must seed an adminChanged OS on the first branch')

    await waitFor(() => expect(screen.getByText(changed.number)).toBeInTheDocument())
    expect(screen.getAllByText('Não visualizado').length).toBeGreaterThan(0)
  })

  it('switches branches via the selector and reloads the list', async () => {
    const user = userEvent.setup()
    renderPage()

    const firstBranchOrder = serviceOrdersFixture.find(
      (os) => os.branchId === LOCAL_BRANCHES[0].id,
    )!
    await waitFor(() => expect(screen.getByText(firstBranchOrder.number)).toBeInTheDocument())

    await user.selectOptions(screen.getByLabelText('Filial:'), LOCAL_BRANCHES[1].id)

    const secondBranchOrder = serviceOrdersFixture.find(
      (os) => os.branchId === LOCAL_BRANCHES[1].id,
    )
    if (secondBranchOrder) {
      await waitFor(() => expect(screen.getByText(secondBranchOrder.number)).toBeInTheDocument())
    }
    expect(screen.queryByText(firstBranchOrder.number)).not.toBeInTheDocument()
  })

  it('links "Ver" to the correct OS detail path', async () => {
    renderPage()

    const target = serviceOrdersFixture.find((os) => os.branchId === LOCAL_BRANCHES[0].id)!
    await waitFor(() => expect(screen.getByText(target.number)).toBeInTheDocument())

    const row = screen.getByText(target.number).closest('tr')!
    expect(within(row).getByRole('link', { name: 'Ver' })).toHaveAttribute(
      'href',
      `/centro/ordens-de-servico/${target.id}`,
    )
  })
```

Apply the equivalent change to `src/pages/Centro/ServiceOrders/Nova/index.test.tsx`. Replace the top of the file (imports through `afterAll`) with:

```tsx
import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Routes, Route } from 'react-router'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import NewServiceOrderPage from './index'
import { useAuth } from '@/hooks/auth'
import { serviceOrdersHandlers } from '@/mocks/handlers/serviceOrders'
import { serviceOrdersFixture, resetServiceOrdersFixture } from '@/mocks/data/serviceOrders'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

const LOCAL_BRANCH = {
  id: 'branch-1',
  documentation_center_id: 'center-1',
  name: 'Unidade Matriz',
}

const server = setupServer(
  http.get('*/users/:firebaseId/branches', () => HttpResponse.json([LOCAL_BRANCH])),
  ...serviceOrdersHandlers,
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  resetServiceOrdersFixture()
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
```

Then, within `describe('NewServiceOrderPage', ...)`:

- Update the first test to pass `LOCAL_BRANCH.id` instead of `branchesFixture[0].id`:

```tsx
  it('shows a validation error when required fields are missing on submit', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('Informe o nome do ortodontista.')).toBeInTheDocument()
  })
```

- **Delete** the `'disables submit and shows a message when the branch has no credits'` test entirely. Credits are now a fixed client-side stub (`STUB_CREDIT_BALANCE = 100`, always positive) — there is no way left to make a branch have zero credits, so this scenario can no longer be exercised. (This is a direct, intended consequence of credits becoming decorative, not an oversight — flagged here explicitly.)

- Replace the `'does not claim the branch has no credits while the branch list is still loading'` test (still meaningful — it proves no false-positive "no credits" message flashes during the loading window):

```tsx
  it('does not claim the branch has no credits while the branch list is still loading', async () => {
    let resolveBranches: () => void = () => {}
    server.use(
      http.get('*/users/:firebaseId/branches', async () => {
        await new Promise<void>((resolve) => {
          resolveBranches = resolve
        })
        return HttpResponse.json([LOCAL_BRANCH])
      }),
    )
    renderPage(LOCAL_BRANCH.id)

    expect(screen.queryByText('Sem créditos disponíveis nesta filial.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()

    resolveBranches()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enviar' })).toBeEnabled())
    expect(screen.queryByText('Sem créditos disponíveis nesta filial.')).not.toBeInTheDocument()
  })
```

- Replace the final `'creates the service order, deducts a credit, and returns to the list'` test — drop the now-impossible credit-decrement assertions, keep everything about the order itself:

```tsx
  it('creates the service order and returns to the list', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await user.type(screen.getByLabelText('Nome do Ortodontista'), 'Dra. Ana Souza')
    await user.type(screen.getByLabelText('Email do Ortodontista'), 'ana.souza@clinica.com.br')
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

    const created = serviceOrdersFixture.find((os) => os.number === 'OS-09999')
    expect(created).toBeDefined()
    expect(created?.orthodontistName).toBe('Dra. Ana Souza')
    expect(created?.planningOpinion).toBe('orto_cirurgico')
    expect(created?.branchName).toBe(LOCAL_BRANCH.name)
    expect(created?.files.upperArchScan).toBe('superior.stl')
  })
```

- [ ] **Step 9: Remove the now-orphaned credit-decrement logic from the Service Orders mock handler**

`src/mocks/handlers/serviceOrders.ts` currently imports `branchesFixture` (from the file being deleted in Step 10) solely to decrement a branch's credit balance on OS creation — dead code now that credits aren't backed by any mock data. In `src/mocks/handlers/serviceOrders.ts`, remove the import:

```ts
import { branchesFixture } from '../data/branches'
```

and remove this block from the `POST '*/service-orders'` handler:

```ts
    const branch = branchesFixture.find((b) => b.id === input.branchId)
    if (branch) branch.creditBalance -= 1
```

(The rest of the handler — building `created`, pushing it to `serviceOrdersFixture`, returning `201` — is unchanged.)

- [ ] **Step 10: Remove the Branches mock and update the base URL default**

In `src/mocks/handlers/index.ts`, remove `branchesHandlers`:

```ts
import { serviceOrdersHandlers } from './serviceOrders'

export const handlers = [...serviceOrdersHandlers]
```

Delete `src/mocks/handlers/branches.ts` and `src/mocks/data/branches.ts` (no longer referenced anywhere).

In `.env.example`, update the base URL default:

```
VITE_API_BASE_URL=http://localhost:3001
```

(Replacing the previous `http://localhost:3000/api` — a placeholder guessed before any real backend existed; `.env.example`'s comment above the `VITE_USE_MOCKS` line already documents the mock/real-backend distinction and needs no change.)

- [ ] **Step 11: Run the full suite, build, and lint**

Run: `npm test -- --run`
Expected: PASS, all files — including `Centro/Branches/index.test.tsx` (7 tests), `Centro/ServiceOrders/index.test.tsx` (5 tests), `Centro/ServiceOrders/Nova/index.test.tsx` (3 tests, one fewer than the original 4 since the impossible credits test was removed), and everything else untouched by this task.

Run: `npm run build`
Expected: PASS — confirms no dangling import of the deleted `src/mocks/handlers/branches.ts` / `src/mocks/data/branches.ts` remains anywhere.

Run: `npm run lint`
Expected: PASS, 0 warnings.

- [ ] **Step 12: Commit**

```bash
git add src/@types/Branch.ts src/shared/api/Branches/index.ts src/pages/Centro/Branches/index.tsx src/pages/Centro/Branches/NewBranchModal.tsx src/pages/Centro/Branches/index.test.tsx src/pages/Centro/ServiceOrders/index.tsx src/pages/Centro/ServiceOrders/index.test.tsx src/pages/Centro/ServiceOrders/Nova/index.tsx src/pages/Centro/ServiceOrders/Nova/index.test.tsx src/mocks/handlers/serviceOrders.ts src/mocks/handlers/index.ts .env.example
git rm src/mocks/handlers/branches.ts src/mocks/data/branches.ts
git commit -m "feat: integrate Branches with the real backend"
```
