# Branches: Edit Action & Created Date Column Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let users edit a branch's name from the Filiais list, and show each branch's creation date in the table.

**Architecture:** Add two columns ("Criado em", "Ações") to the existing `Table<Branch>` in `src/pages/Centro/Branches/index.tsx`. The "Ações" column's edit icon opens a new `EditBranchModal.tsx`, a sibling to the existing `NewBranchModal.tsx`, which reuses the already-implemented `branchHooks.useUpdate()` mutation. No new route, no new types.

**Tech Stack:** React, TypeScript, react-hook-form, zod, `@tanstack/react-query`, lucide-react, vitest, @testing-library/react.

## Global Constraints

- `createdAt` is a full ISO 8601 timestamp already returned by the real API — format with `new Date(branch.createdAt).toLocaleDateString('pt-BR')`. Do not create a new date-formatting utility and do not reuse `formatDateOnly` (that helper is only correct for date-only fields with no time component).
- No new route for editing — edit is modal-based, matching create.
- No new TypeScript type for the update input — `branchHooks.useUpdate()`'s input type is `Partial<CreateBranchInput>`, and `{ name: string }` already satisfies that.
- Only the `name` field is editable. `documentationCenterName` and `creditBalance` are frontend-only stubs and must not be exposed in the edit form.

---

### Task 1: Add "Criado em" and "Ações" (edit) columns to the Branches table, wired to a new EditBranchModal

**Files:**
- Create: `src/pages/Centro/Branches/EditBranchModal.tsx`
- Create: `src/pages/Centro/Branches/EditBranchModal.test.tsx`
- Modify: `src/pages/Centro/Branches/index.tsx`
- Modify: `src/pages/Centro/Branches/index.test.tsx`

**Interfaces:**
- Consumes: `branchHooks.useUpdate()` from `src/shared/api/Branches/index.ts` — returns `{ mutate, isPending }` where `mutate` accepts `({ id, input }: { id: string; input: Partial<CreateBranchInput> }, options?: { onSuccess?: () => void })`, per `src/shared/api/createResourceHooks.ts:114-133`. Toasts and cache invalidation already happen inside this hook — do not add your own.
- Consumes: `Branch` type from `@/@types` (`id`, `name`, `createdAt` fields used here).
- Consumes: `Modal` from `@/components/Modal` — props `{ open: boolean; onClose: () => void; title: string; children: ReactNode }`.
- Consumes: `Input` from `@/components/Form/Input` — props extend `InputHTMLAttributes`, plus `{ label: string; error?: string }`.
- Consumes: `Button` from `@/components/Button` — props extend `ButtonHTMLAttributes`, plus `{ isLoading?: boolean; variant?: 'primary' | 'secondary' }`.
- Produces: `EditBranchModal` default export with props `{ branch: Branch | null; onClose: () => void }`. Renders `Modal`'s `open` as `Boolean(branch)`. When `branch` is `null`, the form has no data to prefill, but the component must still render (it stays mounted so `Modal`'s own close/unmount logic and exit consistent with `NewBranchModal`'s always-mounted pattern) — guard prefill logic so it only runs when `branch` is non-null.

- [ ] **Step 1: Write the failing test for EditBranchModal**

Create `src/pages/Centro/Branches/EditBranchModal.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import EditBranchModal from './EditBranchModal'
import type { Branch } from '@/@types'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const BRANCH: Branch = {
  id: '5',
  documentationCenterId: '4',
  name: 'Filial Moema',
  createdAt: '2026-02-01T00:00:00.000Z',
  documentationCenterName: 'OrtoDoc Imagem',
  creditBalance: 100,
}

function renderModal(branch: Branch | null, onClose = vi.fn()) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <EditBranchModal branch={branch} onClose={onClose} />
    </QueryClientProvider>,
  )
}

describe('EditBranchModal', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  it('prefills the name field with the branch being edited', () => {
    renderModal(BRANCH)

    expect(screen.getByRole('dialog', { name: 'Editar Filial' })).toBeInTheDocument()
    expect(screen.getByLabelText('Nome da filial')).toHaveValue('Filial Moema')
  })

  it('shows a validation error on empty submit', async () => {
    const user = userEvent.setup()
    renderModal(BRANCH)

    await user.clear(screen.getByLabelText('Nome da filial'))
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(await screen.findByText('Informe o nome da filial.')).toBeInTheDocument()
  })

  it('submits a PATCH with only the name field and calls onClose on success', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({
        id: 5,
        documentation_center_id: 4,
        name: 'Filial Moema Renomeada',
        created_at: '2026-02-01T00:00:00.000Z',
        updated_at: '2026-02-02T00:00:00.000Z',
      }),
    )
    renderModal(BRANCH, onClose)

    await user.clear(screen.getByLabelText('Nome da filial'))
    await user.type(screen.getByLabelText('Nome da filial'), 'Filial Moema Renomeada')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(onClose).toHaveBeenCalled())

    const patchCall = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === 'PATCH')
    expect(patchCall?.[0]).toContain('/branches/5')
    expect(JSON.parse(patchCall![1]!.body as string)).toEqual({
      branch: { name: 'Filial Moema Renomeada' },
    })
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/pages/Centro/Branches/EditBranchModal.test.tsx`
Expected: FAIL — `Cannot find module './EditBranchModal'` (file doesn't exist yet).

- [ ] **Step 3: Implement EditBranchModal**

Create `src/pages/Centro/Branches/EditBranchModal.tsx`:

```tsx
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import Modal from '@/components/Modal'
import Input from '@/components/Form/Input'
import Button from '@/components/Button'
import { branchHooks } from '@/shared/api/Branches'
import type { Branch } from '@/@types'

const branchSchema = z.object({
  name: z.string().min(1, 'Informe o nome da filial.'),
})

type BranchFormValues = z.infer<typeof branchSchema>

interface EditBranchModalProps {
  branch: Branch | null
  onClose: () => void
}

export default function EditBranchModal({ branch, onClose }: EditBranchModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<BranchFormValues>({ resolver: zodResolver(branchSchema) })
  const { mutate, isPending } = branchHooks.useUpdate()

  useEffect(() => {
    if (branch) reset({ name: branch.name })
  }, [branch, reset])

  function onSubmit(values: BranchFormValues) {
    if (!branch) return
    mutate({ id: branch.id, input: { name: values.name } }, { onSuccess: onClose })
  }

  return (
    <Modal open={Boolean(branch)} onClose={onClose} title="Editar Filial">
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

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/pages/Centro/Branches/EditBranchModal.test.tsx`
Expected: PASS (all 3 tests)

- [ ] **Step 5: Write the failing test for the table's new columns and edit wiring**

Add to `src/pages/Centro/Branches/index.test.tsx` (inside the existing `describe('CentroBranchesPage', ...)` block, after the existing tests):

```tsx
  it('shows the created date for each branch', async () => {
    vi.mocked(fetch).mockResolvedValue(jsonResponse(RAW_BRANCHES))
    renderPage()

    await waitFor(() => expect(screen.getByText('Filial Paulista')).toBeInTheDocument())
    // Derived from the fixture rather than a hardcoded string: created_at is a
    // full timestamp (not a date-only field), so which calendar date it
    // renders as depends on the machine's local timezone — computing the
    // expectation the same way the component does keeps this test passing
    // regardless of the timezone it runs in.
    expect(
      screen.getByText(new Date(RAW_BRANCHES[0].created_at).toLocaleDateString('pt-BR')),
    ).toBeInTheDocument()
    expect(
      screen.getByText(new Date(RAW_BRANCHES[1].created_at).toLocaleDateString('pt-BR')),
    ).toBeInTheDocument()
  })

  it('opens the edit modal prefilled with the row branch, and updates it on submit', async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockResolvedValue(jsonResponse(RAW_BRANCHES))
    renderPage()

    await waitFor(() => expect(screen.getByText('Filial Paulista')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Editar Filial Paulista' }))
    expect(screen.getByRole('dialog', { name: 'Editar Filial' })).toBeInTheDocument()
    expect(screen.getByLabelText('Nome da filial')).toHaveValue('Filial Paulista')

    const updatedBranch = {
      id: 3,
      documentation_center_id: 4,
      name: 'Filial Paulista Renomeada',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-03T00:00:00.000Z',
    }
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(updatedBranch))
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse([updatedBranch, RAW_BRANCHES[1]]),
    )

    await user.clear(screen.getByLabelText('Nome da filial'))
    await user.type(screen.getByLabelText('Nome da filial'), 'Filial Paulista Renomeada')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByText('Filial Paulista Renomeada')).toBeInTheDocument()

    const patchCall = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === 'PATCH')
    expect(patchCall?.[0]).toContain('/branches/3')
  })
```

- [ ] **Step 6: Run the test to verify it fails**

Run: `npx vitest run src/pages/Centro/Branches/index.test.tsx`
Expected: FAIL — no element with text `01/01/2026` and no button named `Editar Filial Paulista` (columns don't exist yet).

- [ ] **Step 7: Implement the table columns and modal wiring**

Replace the full contents of `src/pages/Centro/Branches/index.tsx`:

```tsx
import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { useAuth } from '@/hooks/auth'
import { branchHooks } from '@/shared/api/Branches'
import Button from '@/components/Button'
import Table from '@/components/Table'
import NewBranchModal from './NewBranchModal'
import EditBranchModal from './EditBranchModal'
import type { Branch } from '@/@types'

export default function CentroBranchesPage() {
  const { user } = useAuth()
  const [isModalOpen, setModalOpen] = useState(false)
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null)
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

      <Table<Branch>
        columns={[
          {
            header: 'Nome',
            cell: (branch) => branch.name,
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Criado em',
            cell: (branch) => new Date(branch.createdAt).toLocaleDateString('pt-BR'),
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Ações',
            cell: (branch) => (
              <button
                type="button"
                onClick={() => setEditingBranch(branch)}
                aria-label={`Editar ${branch.name}`}
                className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-700 dark:hover:text-gray-300"
              >
                <Pencil size={16} />
              </button>
            ),
          },
        ]}
        data={branches}
        getRowKey={(branch) => branch.id}
        isLoading={isLoading}
        isError={isError}
        errorText="Não foi possível carregar as filiais."
        emptyText="Nenhuma filial cadastrada."
      />

      <NewBranchModal open={isModalOpen} onClose={() => setModalOpen(false)} />
      <EditBranchModal branch={editingBranch} onClose={() => setEditingBranch(null)} />
    </div>
  )
}
```

- [ ] **Step 8: Run the test to verify it passes**

Run: `npx vitest run src/pages/Centro/Branches/index.test.tsx`
Expected: PASS (all tests, including the two new ones)

- [ ] **Step 9: Run the full test suite and typecheck**

Run: `npx vitest run src/pages/Centro/Branches/ && npx tsc --noEmit`
Expected: All tests PASS, no type errors.

- [ ] **Step 10: Commit**

```bash
git add src/pages/Centro/Branches/EditBranchModal.tsx src/pages/Centro/Branches/EditBranchModal.test.tsx src/pages/Centro/Branches/index.tsx src/pages/Centro/Branches/index.test.tsx
git commit -m "feat: add branch edit action and created date column to Filiais table"
```
