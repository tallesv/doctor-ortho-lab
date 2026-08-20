# Shared Table Component + Client-Side Pagination Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the four near-identical hand-rolled `<table>` blocks (Admin Queue, Centro's OS list, Centro's Branches, Orto's Reports) with one generic, reusable `Table<T>` component, and add always-on client-side pagination to it.

**Architecture:** One new generic component (`src/components/Table.tsx`), following the same `value`/callback-prop convention already established by `SearchSelect<T>`. Four behavior-preserving retrofits, one per existing table. `colSpan` is derived from the `columns` array instead of hand-tracked. Pagination slices `data` client-side and clamps the current page at render time — no effects, no query-param involvement.

**Tech Stack:** React + TypeScript, Vitest + Testing Library.

## Global Constraints

- New code must not use `unknown` as a type.
- `Table<T>` must stay fully generic and storage-agnostic — no page-specific logic, copy, or domain types inside `src/components/Table.tsx` itself. Every column, every piece of copy (`errorText`/`emptyText`), and every cell renderer comes from the caller.
- Each retrofit task (Tasks 2–5) is a behavior-preserving refactor: the page's existing test file must NOT be modified, and must pass with the exact same test count before and after. Every current fixture across all four pages is well under the default `pageSize` of 10, so no existing test should ever see the new pagination footer.
- `npm run lint` has zero-warnings tolerance; `npm run build` runs `tsc` before bundling. Both must pass before any task is considered done.

---

### Task 1: Build the generic `Table<T>` component with pagination

**Files:**
- Create: `src/components/Table.tsx`
- Test: `src/components/Table.test.tsx`

**Interfaces:**
- Produces: `Table` default export (generic over `T`) and `TableColumn<T>` named export, both from `src/components/Table.tsx`:
  ```ts
  export interface TableColumn<T> {
    header: string
    cell: (row: T) => ReactNode
    cellClassName?: string
  }
  // TableProps<T>: { columns: TableColumn<T>[]; data: T[] | undefined; getRowKey: (row: T) => string;
  //   isLoading?: boolean; isError?: boolean; loadingText?: string (default 'Carregando...');
  //   errorText: string; emptyText: string; pageSize?: number (default 10) }
  ```
  Consumed by Tasks 2–5.

- [ ] **Step 1: Write the failing tests**

Create `src/components/Table.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Table from './Table'

interface Row {
  id: string
  label: string
}

function makeRows(count: number): Row[] {
  return Array.from({ length: count }, (_, i) => ({ id: `row-${i + 1}`, label: `Item ${i + 1}` }))
}

const columns = [{ header: 'Item', cell: (row: Row) => row.label }]

describe('Table', () => {
  it('renders column headers', () => {
    render(
      <Table
        columns={columns}
        data={[]}
        getRowKey={(row: Row) => row.id}
        errorText="Erro"
        emptyText="Vazio"
      />,
    )

    expect(screen.getByRole('columnheader', { name: 'Item' })).toBeInTheDocument()
  })

  it('shows the loading state spanning every column', () => {
    render(
      <Table
        columns={columns}
        data={undefined}
        getRowKey={(row: Row) => row.id}
        isLoading
        errorText="Erro"
        emptyText="Vazio"
      />,
    )

    const cell = screen.getByText('Carregando...')
    expect(cell.closest('td')).toHaveAttribute('colspan', '1')
  })

  it('shows a custom loading message when provided', () => {
    render(
      <Table
        columns={columns}
        data={undefined}
        getRowKey={(row: Row) => row.id}
        isLoading
        loadingText="Buscando..."
        errorText="Erro"
        emptyText="Vazio"
      />,
    )

    expect(screen.getByText('Buscando...')).toBeInTheDocument()
  })

  it('shows the error state', () => {
    render(
      <Table
        columns={columns}
        data={makeRows(2)}
        getRowKey={(row: Row) => row.id}
        isError
        errorText="Não foi possível carregar."
        emptyText="Vazio"
      />,
    )

    expect(screen.getByText('Não foi possível carregar.')).toBeInTheDocument()
  })

  it('shows the empty state when data has no rows', () => {
    render(
      <Table
        columns={columns}
        data={[]}
        getRowKey={(row: Row) => row.id}
        errorText="Erro"
        emptyText="Nada aqui."
      />,
    )

    expect(screen.getByText('Nada aqui.')).toBeInTheDocument()
  })

  it("renders row cells via each column's cell function", () => {
    render(
      <Table
        columns={columns}
        data={makeRows(2)}
        getRowKey={(row: Row) => row.id}
        errorText="Erro"
        emptyText="Vazio"
      />,
    )

    expect(screen.getByText('Item 1')).toBeInTheDocument()
    expect(screen.getByText('Item 2')).toBeInTheDocument()
  })

  it('hides the pagination footer when every row fits on one page', () => {
    render(
      <Table
        columns={columns}
        data={makeRows(5)}
        getRowKey={(row: Row) => row.id}
        errorText="Erro"
        emptyText="Vazio"
        pageSize={10}
      />,
    )

    expect(screen.queryByText(/Mostrando/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Próxima' })).not.toBeInTheDocument()
  })

  it('shows the pagination footer, first page only, when rows exceed the page size', () => {
    render(
      <Table
        columns={columns}
        data={makeRows(25)}
        getRowKey={(row: Row) => row.id}
        errorText="Erro"
        emptyText="Vazio"
        pageSize={10}
      />,
    )

    expect(screen.getByText('Mostrando 1–10 de 25')).toBeInTheDocument()
    expect(screen.getByText('Página 1 de 3')).toBeInTheDocument()
    expect(screen.getByText('Item 1')).toBeInTheDocument()
    expect(screen.getByText('Item 10')).toBeInTheDocument()
    expect(screen.queryByText('Item 11')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Próxima' })).toBeEnabled()
  })

  it('advances to the next page and back with Anterior/Próxima', async () => {
    const user = userEvent.setup()
    render(
      <Table
        columns={columns}
        data={makeRows(25)}
        getRowKey={(row: Row) => row.id}
        errorText="Erro"
        emptyText="Vazio"
        pageSize={10}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Próxima' }))

    expect(screen.getByText('Mostrando 11–20 de 25')).toBeInTheDocument()
    expect(screen.getByText('Página 2 de 3')).toBeInTheDocument()
    expect(screen.getByText('Item 11')).toBeInTheDocument()
    expect(screen.queryByText('Item 1')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeEnabled()

    await user.click(screen.getByRole('button', { name: 'Próxima' }))

    expect(screen.getByText('Mostrando 21–25 de 25')).toBeInTheDocument()
    expect(screen.getByText('Página 3 de 3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Próxima' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Anterior' }))

    expect(screen.getByText('Mostrando 11–20 de 25')).toBeInTheDocument()
  })

  it('computes colSpan from the number of columns for the loading/error/empty rows', () => {
    const multiColumns = [
      { header: 'A', cell: () => 'a' },
      { header: 'B', cell: () => 'b' },
      { header: 'C', cell: () => 'c' },
    ]
    render(
      <Table
        columns={multiColumns}
        data={[]}
        getRowKey={(row: Row) => row.id}
        errorText="Erro"
        emptyText="Vazio"
      />,
    )

    expect(screen.getByText('Vazio').closest('td')).toHaveAttribute('colspan', '3')
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test -- src/components/Table.test.tsx`
Expected: FAIL — `./Table` does not exist yet.

- [ ] **Step 3: Implement the component**

Create `src/components/Table.tsx`:

```tsx
import { useState, type ReactNode } from 'react'
import Button from '@/components/Button'
import { cn } from '@/utils/cn'

export interface TableColumn<T> {
  header: string
  cell: (row: T) => ReactNode
  cellClassName?: string
}

interface TableProps<T> {
  columns: TableColumn<T>[]
  data: T[] | undefined
  getRowKey: (row: T) => string
  isLoading?: boolean
  isError?: boolean
  loadingText?: string
  errorText: string
  emptyText: string
  pageSize?: number
}

export default function Table<T>({
  columns,
  data,
  getRowKey,
  isLoading,
  isError,
  loadingText = 'Carregando...',
  errorText,
  emptyText,
  pageSize = 10,
}: TableProps<T>) {
  const [page, setPage] = useState(1)

  const totalRows = data?.length ?? 0
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize))
  const currentPage = Math.min(Math.max(page, 1), totalPages)
  const startIndex = (currentPage - 1) * pageSize
  const pageRows = data ? data.slice(startIndex, startIndex + pageSize) : []
  const rangeStart = totalRows === 0 ? 0 : startIndex + 1
  const rangeEnd = Math.min(startIndex + pageSize, totalRows)

  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 dark:bg-gray-800">
            <tr>
              {columns.map((column, index) => (
                <th
                  key={index}
                  scope="col"
                  className="px-4 py-2 font-medium text-gray-600 dark:text-gray-300"
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-6 text-center text-gray-500 dark:text-gray-400"
                >
                  {loadingText}
                </td>
              </tr>
            )}
            {!isLoading && isError && (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-6 text-center text-red-600 dark:text-red-400"
                >
                  {errorText}
                </td>
              </tr>
            )}
            {!isLoading && !isError && totalRows === 0 && (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-6 text-center text-gray-500 dark:text-gray-400"
                >
                  {emptyText}
                </td>
              </tr>
            )}
            {pageRows.map((row) => (
              <tr key={getRowKey(row)} className="border-t border-gray-200 dark:border-gray-700">
                {columns.map((column, index) => (
                  <td key={index} className={cn('px-4 py-2', column.cellClassName)}>
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-4 text-sm text-gray-600 dark:text-gray-400">
          <span>
            Mostrando {rangeStart}–{rangeEnd} de {totalRows}
          </span>
          <div className="flex items-center gap-3">
            <Button
              type="button"
              onClick={() => setPage((p) => Math.max(p - 1, 1))}
              disabled={currentPage <= 1}
            >
              Anterior
            </Button>
            <span>
              Página {currentPage} de {totalPages}
            </span>
            <Button
              type="button"
              onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
              disabled={currentPage >= totalPages}
            >
              Próxima
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm test -- src/components/Table.test.tsx`
Expected: PASS (all 10 tests)

- [ ] **Step 5: Commit**

```bash
git add src/components/Table.tsx src/components/Table.test.tsx
git commit -m "feat: add generic Table component with client-side pagination"
```

---

### Task 2: Retrofit Admin Queue onto `Table`

**Files:**
- Modify: `src/pages/Admin/Queue/index.tsx`

**Interfaces:**
- Consumes: `Table<RealServiceOrder>` (Task 1) from `@/components/Table`.
- Produces: no change to `AdminQueuePage`'s rendered output or behavior — `src/pages/Admin/Queue/index.test.tsx` is not modified and must pass unchanged, same test count, before and after.

- [ ] **Step 1: Confirm the baseline is green**

Run: `npm test -- src/pages/Admin/Queue/index.test.tsx`
Expected: PASS (7 tests, against the current hand-rolled `<table>`)

- [ ] **Step 2: Replace the table markup with `Table`**

Replace the full contents of `src/pages/Admin/Queue/index.tsx`:

```tsx
import { Link } from 'react-router'
import Table from '@/components/Table'
import { realServiceOrdersHooks } from '@/shared/api/RealServiceOrders'
import { getRealStatusLabel } from '@/utils/realServiceOrderStatus'
import type { RealServiceOrder } from '@/@types'

export default function AdminQueuePage() {
  const { data: serviceOrders, isLoading, isError } = realServiceOrdersHooks.useList()

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
          Fila de Solicitações
        </h1>
      </div>

      <Table<RealServiceOrder>
        columns={[
          {
            header: 'Filial',
            cell: (os) => os.branch.name,
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Ortodontista',
            cell: (os) => os.orthodontist.name,
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Ordem de Serviço',
            cell: (os) => os.orderNumber,
            cellClassName: 'font-mono text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Status',
            cell: (os) => (
              <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                {getRealStatusLabel(os.status)}
              </span>
            ),
          },
          {
            header: '',
            cell: (os) => (
              <Link
                to={`/admin/relatorios/${os.id}`}
                className="text-sm font-medium text-sky-600 hover:underline dark:text-sky-400"
              >
                Ver
              </Link>
            ),
          },
        ]}
        data={serviceOrders}
        getRowKey={(os) => os.id}
        isLoading={isLoading}
        isError={isError}
        errorText="Não foi possível carregar as ordens de serviço."
        emptyText="Nenhuma ordem de serviço encontrada."
      />
    </div>
  )
}
```

- [ ] **Step 3: Run the existing test suite to verify it still passes unchanged**

Run: `npm test -- src/pages/Admin/Queue/index.test.tsx`
Expected: PASS (7 tests — same count as Step 1's baseline, no test file changes)

- [ ] **Step 4: Commit**

```bash
git add src/pages/Admin/Queue/index.tsx
git commit -m "refactor: retrofit Admin Queue onto the shared Table component"
```

---

### Task 3: Retrofit Orto Reports onto `Table`

**Files:**
- Modify: `src/pages/Orto/Reports/index.tsx`

**Interfaces:**
- Consumes: `Table<RealServiceOrder>` (Task 1).
- Produces: no behavior change — `src/pages/Orto/Reports/index.test.tsx` unmodified, same test count before and after.

- [ ] **Step 1: Confirm the baseline is green**

Run: `npm test -- src/pages/Orto/Reports/index.test.tsx`
Expected: PASS (6 tests)

- [ ] **Step 2: Replace the table markup with `Table`**

Replace the full contents of `src/pages/Orto/Reports/index.tsx`:

```tsx
import { Link } from 'react-router'
import { useAuth } from '@/hooks/auth'
import Table from '@/components/Table'
import { realServiceOrdersByUserHooks } from '@/shared/api/RealServiceOrders'
import { getRealStatusLabel } from '@/utils/realServiceOrderStatus'
import { formatDateOnly } from '@/utils/formatDateOnly'
import type { RealServiceOrder } from '@/@types'

export default function OrtoReportsPage() {
  const { user } = useAuth()
  const hasUid = Boolean(user?.uid)
  const {
    data: serviceOrders,
    isLoading,
    isError,
  } = realServiceOrdersByUserHooks.useList(
    hasUid ? { firebaseId: user!.uid } : undefined,
    { enabled: hasUid },
  )
  const rows = hasUid ? serviceOrders : []

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
          Meus Relatórios
        </h1>
      </div>

      <Table<RealServiceOrder>
        columns={[
          {
            header: 'Filial',
            cell: (os) => os.branch.name,
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Ordem de Serviço',
            cell: (os) => os.orderNumber,
            cellClassName: 'font-mono text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Recebido em',
            cell: (os) => formatDateOnly(os.requestDate),
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Status',
            cell: (os) => (
              <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                {getRealStatusLabel(os.status)}
              </span>
            ),
          },
          {
            header: '',
            cell: (os) => (
              <Link
                to={`/orto/${os.id}`}
                className="text-sm font-medium text-sky-600 hover:underline dark:text-sky-400"
              >
                Ver
              </Link>
            ),
          },
        ]}
        data={rows}
        getRowKey={(os) => os.id}
        isLoading={isLoading}
        isError={isError}
        errorText="Não foi possível carregar os relatórios."
        emptyText="Nenhum relatório encontrado."
      />
    </div>
  )
}
```

- [ ] **Step 3: Run the existing test suite to verify it still passes unchanged**

Run: `npm test -- src/pages/Orto/Reports/index.test.tsx`
Expected: PASS (6 tests — same count as Step 1's baseline)

- [ ] **Step 4: Commit**

```bash
git add src/pages/Orto/Reports/index.tsx
git commit -m "refactor: retrofit Orto Reports onto the shared Table component"
```

---

### Task 4: Retrofit Centro Branches onto `Table`

**Files:**
- Modify: `src/pages/Centro/Branches/index.tsx`

**Interfaces:**
- Consumes: `Table<Branch>` (Task 1).
- Produces: no behavior change — `src/pages/Centro/Branches/index.test.tsx` unmodified, same test count before and after.

- [ ] **Step 1: Confirm the baseline is green**

Run: `npm test -- src/pages/Centro/Branches/index.test.tsx`
Expected: PASS (7 tests)

- [ ] **Step 2: Replace the table markup with `Table`**

Replace the full contents of `src/pages/Centro/Branches/index.tsx`:

```tsx
import { useState } from 'react'
import { useAuth } from '@/hooks/auth'
import { branchHooks } from '@/shared/api/Branches'
import Button from '@/components/Button'
import Table from '@/components/Table'
import NewBranchModal from './NewBranchModal'
import type { Branch } from '@/@types'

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

      <Table<Branch>
        columns={[
          {
            header: 'Nome',
            cell: (branch) => branch.name,
            cellClassName: 'text-gray-900 dark:text-gray-100',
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
    </div>
  )
}
```

- [ ] **Step 3: Run the existing test suite to verify it still passes unchanged**

Run: `npm test -- src/pages/Centro/Branches/index.test.tsx`
Expected: PASS (7 tests — same count as Step 1's baseline)

- [ ] **Step 4: Commit**

```bash
git add src/pages/Centro/Branches/index.tsx
git commit -m "refactor: retrofit Centro Branches onto the shared Table component"
```

---

### Task 5: Retrofit Centro ServiceOrders onto `Table`, and record the pagination interim state in `CLAUDE.md`

**Files:**
- Modify: `src/pages/Centro/ServiceOrders/index.tsx`
- Modify: `CLAUDE.md`

**Interfaces:**
- Consumes: `Table<RealServiceOrder>` (Task 1).
- Produces: no behavior change — `src/pages/Centro/ServiceOrders/index.test.tsx` unmodified, same test count before and after. This is the last of the four retrofits, so its final step documents the finished, deployed state.

- [ ] **Step 1: Confirm the baseline is green**

Run: `npm test -- src/pages/Centro/ServiceOrders/index.test.tsx`
Expected: PASS (7 tests)

- [ ] **Step 2: Replace the table markup with `Table`**

Replace the full contents of `src/pages/Centro/ServiceOrders/index.tsx`:

```tsx
import type { ChangeEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAuth } from '@/hooks/auth'
import { branchHooks } from '@/shared/api/Branches'
import { realServiceOrdersByBranchHooks } from '@/shared/api/RealServiceOrders'
import { getRealStatusLabel } from '@/utils/realServiceOrderStatus'
import { formatDateOnly } from '@/utils/formatDateOnly'
import Table from '@/components/Table'
import type { RealServiceOrder } from '@/@types'

export default function CentroServiceOrdersPage() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const { data: branches, isError: isBranchesError } = branchHooks.useList(
    user?.uid ? { firebaseId: user.uid } : undefined,
  )

  const branchIdParam = searchParams.get('branchId')
  const selectedBranchId = branchIdParam ?? branches?.[0]?.id
  const selectedBranch = branches?.find((branch) => branch.id === selectedBranchId)

  const {
    data: serviceOrders,
    isLoading,
    isError,
  } = realServiceOrdersByBranchHooks.useList(
    selectedBranchId ? { branchId: selectedBranchId } : undefined,
    { enabled: Boolean(selectedBranchId) },
  )

  function handleBranchChange(event: ChangeEvent<HTMLSelectElement>) {
    setSearchParams({ branchId: event.target.value })
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
          Ordens de Serviço
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-gray-600 dark:text-gray-400">
          O assistente automático receberá a documentação e fornecerá uma segunda opinião sobre o
          diagnóstico, bem como sobre as possibilidades de abordagens e diagnósticos exclusivamente
          ortodônticos.
        </p>
      </div>

      {isBranchesError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          Não foi possível carregar as filiais.
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
          Filial:
          <select
            value={selectedBranchId ?? ''}
            onChange={handleBranchChange}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
          >
            {branches?.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        </label>

        <Link
          to={`/centro/ordens-de-servico/nova${selectedBranchId ? `?branchId=${selectedBranchId}` : ''}`}
          className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600"
        >
          + Nova Ordem de Serviço
        </Link>
      </div>

      {selectedBranch && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
          Créditos disponíveis: <strong>{selectedBranch.creditBalance}</strong>
        </div>
      )}

      <Table<RealServiceOrder>
        columns={[
          {
            header: 'Ordem de Serviço',
            cell: (os) => os.orderNumber,
            cellClassName: 'font-mono text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Ortodontista',
            cell: (os) => os.orthodontist.name,
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Enviado em',
            cell: (os) => formatDateOnly(os.requestDate),
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Status',
            cell: (os) => (
              <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                {getRealStatusLabel(os.status)}
              </span>
            ),
          },
          {
            header: '',
            cell: (os) => (
              <Link
                to={`/centro/ordens-de-servico/${os.id}`}
                className="text-sm font-medium text-sky-600 hover:underline dark:text-sky-400"
              >
                Ver
              </Link>
            ),
          },
        ]}
        data={serviceOrders}
        getRowKey={(os) => os.id}
        isLoading={isLoading}
        isError={isError}
        errorText="Não foi possível carregar as ordens de serviço."
        emptyText="Nenhuma ordem de serviço enviada para esta filial."
      />
    </div>
  )
}
```

- [ ] **Step 3: Run the existing test suite to verify it still passes unchanged**

Run: `npm test -- src/pages/Centro/ServiceOrders/index.test.tsx`
Expected: PASS (7 tests — same count as Step 1's baseline)

- [ ] **Step 4: Update `CLAUDE.md`'s "Server-driven tables" note**

In `CLAUDE.md`, find (search for `Server-driven tables`):

```
- **Server-driven tables:** pagination/filtering/sorting for the Admin queue and Center's OS table go through Rails query params, not client-side filtering of a fully-fetched list. Filters become part of the query key naturally.
```

Replace with:

```
- **Server-driven tables:** pagination/filtering/sorting for the Admin queue and Center's OS table go through Rails query params, not client-side filtering of a fully-fetched list. Filters become part of the query key naturally. **Current state:** no backend endpoint accepts pagination query params yet, so all four tables in the app (Admin's queue, Centro's OS list and Branches list, Orto's Reports) paginate entirely client-side via the shared `Table` component (`src/components/Table.tsx`, `pageSize` prop, default 10) — a deliberate interim step, to be swapped for server-driven pagination (at least for the two tables named above) once that backend support exists.
```

- [ ] **Step 5: Run the full verification suite**

Run, in order: `npm run build`, `npm run lint`, `npm test`
Expected: all three succeed.

- [ ] **Step 6: Commit**

```bash
git add src/pages/Centro/ServiceOrders/index.tsx CLAUDE.md
git commit -m "refactor: retrofit Centro Service Orders onto Table, document pagination interim state"
```

---

## Self-Review Notes

- **Spec coverage:** Section A (`Table<T>`) → Task 1. Section B (pagination) → Task 1. Section C (retrofit) → Tasks 2–5. Section D (`CLAUDE.md`) → Task 5 Step 4. Non-goals respected: no backend/query-param changes anywhere, no sorting/filtering UI, no page-size selector UI, no changes to any table's existing columns/copy beyond the mechanical `Table` swap.
- **Placeholder scan:** No TBDs; every step shows literal code.
- **Type consistency:** `TableColumn<T>`/`TableProps<T>` (Task 1) are consumed identically by all four retrofits — `Table<RealServiceOrder>` in Tasks 2, 3, 5, `Table<Branch>` in Task 4 — with `getRowKey` always returning the row's existing `id: string` field and `data` always the hook's own `T[] | undefined` result, no adapter/mapping layer needed anywhere.
