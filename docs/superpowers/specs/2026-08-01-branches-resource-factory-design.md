# Branches CRUD via Resource Hook Factory — Design

## Context

The Rails backend for the Documentation Centers module isn't ready yet, but CLAUDE.md's newly-added "CRUD Architecture Patterns" section prescribes a `createResourceHooks(resource, api)` factory shared across all domains (DocumentationCenters, Branches, ServiceOrders) instead of hand-rolling `useXQuery`/`useXMutation` per domain the way `shared/api/Users` was built in the scaffolding pass.

This spec covers building that factory for real, proving it against the simplest domain (**Branches**), and sanity-checking that its generic shape also fits a more complex domain (**Service Orders**) before committing to it as the pattern every future domain will use. Since there's no backend yet, all requests are served by a mocked network layer (MSW) so the exact same `api()`/hook code will work unchanged once Rails exists.

**Why Branches:** CLAUDE.md's own pattern list names "Branch creation... modal from the list" as the literal example of the modal/drawer pattern, and `Branch`'s shape (name, city, state, credit balance) has no relations, file uploads, or status workflow — the cleanest possible proof of the factory before layering domain-specific complexity on top.

**Out of scope:** editing or deleting branches (list + create only, matching CLAUDE.md's stated example); displaying/managing credit balance (Open Decision #4 — credit pack purchases — is still unresolved, so showing a number with no purchase flow behind it would be misleading); any real Service Orders UI, file upload, or status-transition logic (Service Orders is touched only as a type-level generalization check on the factory, not as a built feature); any real backend integration (Rails still doesn't exist — this entire feature runs against MSW mocks).

## A. `createResourceHooks` factory

**File:** `src/shared/api/createResourceHooks.ts`

```ts
interface ResourceHooksOptions {
  entityLabel: string // pt-BR singular label used in toasts, e.g. "Filial"
}

function createResourceHooks<
  T extends { id: string },
  TCreateInput = Partial<T>,
  TUpdateInput = Partial<TCreateInput>,
>(resource: string, options: ResourceHooksOptions) {
  const keys = {
    all: [resource] as const,
    list: (params?: unknown) => [resource, 'list', params] as const,
    detail: (id: string) => [resource, 'detail', id] as const,
  }

  function useList(params?: unknown) {
    return useQuery({
      queryKey: keys.list(params),
      queryFn: () => api<T[]>(`/${resource}${buildQueryString(params)}`),
    })
  }

  function useGet(id: string) {
    return useQuery({
      queryKey: keys.detail(id),
      queryFn: () => api<T>(`/${resource}/${id}`),
      enabled: Boolean(id),
    })
  }

  function useCreate() {
    const queryClient = useQueryClient()
    return useMutation({
      mutationFn: (input: TCreateInput) =>
        api<T>(`/${resource}`, { method: 'POST', body: JSON.stringify(input) }),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: keys.all })
        toast.success(`${options.entityLabel} criada com sucesso.`)
      },
      onError: () => toast.error(`Não foi possível criar ${options.entityLabel.toLowerCase()}.`),
    })
  }

  function useUpdate() {
    const queryClient = useQueryClient()
    return useMutation({
      mutationFn: ({ id, input }: { id: string; input: TUpdateInput }) =>
        api<T>(`/${resource}/${id}`, { method: 'PATCH', body: JSON.stringify(input) }),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: keys.all })
        toast.success(`${options.entityLabel} atualizada com sucesso.`)
      },
      onError: () => toast.error(`Não foi possível atualizar ${options.entityLabel.toLowerCase()}.`),
    })
  }

  function useDelete() {
    const queryClient = useQueryClient()
    return useMutation({
      mutationFn: (id: string) => api<void>(`/${resource}/${id}`, { method: 'DELETE' }),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: keys.all })
        toast.success(`${options.entityLabel} removida com sucesso.`)
      },
      onError: () => toast.error(`Não foi possível remover ${options.entityLabel.toLowerCase()}.`),
    })
  }

  return { keys, useList, useGet, useCreate, useUpdate, useDelete }
}
```

`buildQueryString` is a small local helper (filters out `undefined` values the same way Task 15's `useUsersQuery` fix does, so this known footgun isn't reintroduced).

Every domain becomes a one-liner: `export const branchHooks = createResourceHooks<Branch, CreateBranchInput>('branches', { entityLabel: 'Filial' })`. `keys` is exported alongside the hooks so other code (e.g. a future file-upload hook for Service Orders) can invalidate a domain's cache without reaching into hook internals.

## B. Mock backend (MSW)

- Add `msw` as a dev dependency.
- `src/mocks/data/branches.ts` — a mutable in-memory fixture array seeded with 2-3 branches, representing the signed-in Center's branches. The `POST` handler pushes new entries into it, so create-then-relist behaves realistically within a session (resets on page reload).
- `src/mocks/handlers/branches.ts` — MSW handlers for `GET */branches` and `POST */branches`, matched by **path only** (wildcard origin, e.g. `http.get('*/branches', ...)`) so they intercept regardless of `VITE_API_BASE_URL`'s actual value — including a real `.env`'s real backend URL. Mocking never depends on unsetting a real env var.
- `src/mocks/handlers/index.ts` — aggregates all domain handler arrays (just Branches' for now).
- `src/mocks/browser.ts` — `setupWorker(...handlers)`, started conditionally in `main.tsx` behind a new `VITE_USE_MOCKS` env flag (checked via `import.meta.env.VITE_USE_MOCKS === 'true'`, default off). `.env.example` documents the flag. Flipping to the real backend later is an env change, not a code change.
- Test-side MSW (`setupServer`) is **not** wired into the global `src/test/setup.ts`. It's started locally inside the Branches-related test files (`beforeAll`/`afterEach`/`afterAll`) so it cannot interact with the existing suite's `vi.stubGlobal('fetch', ...)`-based tests.

## C. Branches domain wiring

- `src/@types/Branch.ts` gains a sibling `CreateBranchInput` interface: `{ name: string; city: string; state: string }`. Server-assigned fields (`id`, `documentationCenterId`, `creditBalance`, `createdAt`) are excluded.
- `src/shared/api/Branches/index.ts` replaces the current `.gitkeep`:
  ```ts
  export const branchHooks = createResourceHooks<Branch, CreateBranchInput>('branches', {
    entityLabel: 'Filial',
  })
  ```

## D. UI: Branches page, modal, form

- `src/pages/Centro/Branches/index.tsx` replaces the `Placeholder` with a real page: header + "+ Filial" button (top-right, matching the prototype's action-button placement), a table below (Nome, Cidade, Estado columns), loading and empty states.
- `src/components/Modal.tsx` — a small reusable modal built from scratch as a fixed-position overlay `<div>` (backdrop + centered panel), **not** the native `<dialog>` element: this project's jsdom (v23.2.0) doesn't implement `HTMLDialogElement.showModal()` at all (verified — it throws `TypeError: dialog.showModal is not a function`), which would break every test that opens the modal. ESC-to-close is a manual `keydown` listener in a `useEffect`; backdrop-click-to-close is an `onClick` on the overlay div that ignores clicks on the panel itself (`stopPropagation`). Styled with Tailwind against the existing light/dark tokens. This is the first modal in the app and becomes the shared primitive future screens (e.g. orthodontist pre-registration) will reuse.
- `src/components/Form/Input.tsx` — a basic labeled text input wired for React Hook Form's `register` + inline validation error display, filling in CLAUDE.md's previously-empty `components/Form/` slot.
- `branchSchema` (Zod): `name`, `city`, `state` all required non-empty strings — no format validation on `state` (e.g. UF codes), since that format isn't confirmed anywhere in the project yet.
- Submit flow: `branchHooks.useCreate()` → on success, toast fires (from the factory), modal closes, list re-renders automatically (cache invalidated by the factory's `onSuccess`).

## E. Service Orders generalization check

Inside `createResourceHooks.test.ts`, alongside the Branch-shaped test cases, one additional `describe` block instantiates the factory against a synthetic type shaped like `ServiceOrder` (including its `status` union field and optional `reportUrl`) and exercises `useList`/`useCreate` against MSW handlers defined only within that test file, for a throwaway path. This proves the factory's generics and request/response handling hold for an entity with an enum field and an optional field — without creating any real `shared/api/ServiceOrders` files, pages, or the file-upload/optimistic-update extras that domain will eventually need on top of the factory. `src/shared/api/ServiceOrders/.gitkeep` is untouched.

## F. Testing strategy

- `createResourceHooks.test.ts` (TDD): the Branch-shaped proof (list renders fetched data, create invalidates the list query and shows a toast, `keys` produce the expected query-key shape) plus the Service Orders-shaped generalization check from section E.
- Branches page-level tests (RTL): list renders fetched branches, empty state, opening the modal, submitting the form (validation-error path, and an MSW-backed success path that closes the modal and shows the new branch in the list).
- `Modal.tsx` gets its own unit tests (renders when open, ESC closes it, backdrop click closes it). `Form/Input.tsx` gets its own unit tests (renders label, forwards `register`, displays a validation error message).

## Non-goals / explicitly deferred

- Branch editing, deletion, or credit balance display/management.
- Any real Service Orders feature work (UI, file upload, status transitions, server-driven table/pagination).
- Real backend integration — this entire feature runs against MSW mocks until Rails exists.
- Multi-tenant branch scoping (the mock fixture represents "the" signed-in Center's branches; resolving which Center a signed-in user belongs to is a backend/auth concern out of scope here).
