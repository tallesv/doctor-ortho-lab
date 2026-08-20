# Shared Table Component + Client-Side Pagination — Design

## Context

Four pages (`Admin/Queue`, `Centro/ServiceOrders`, `Centro/Branches`, `Orto/Reports`) each hand-roll their own `<table>` markup — an almost byte-identical shell (wrapper `div`, `<table>`/`<thead>` classes, loading/error/empty row handling with a manually-tracked `colSpan`, row styling) that differs only in columns, cell content, and copy. This duplication already caused one real bug class: `colSpan` has to be manually kept in sync with column count, and drifted once already during the admin-queue real-data rewrite. This builds one generic, reusable `Table` component to replace all four, and adds pagination — client-side only, since no backend endpoint accepts pagination query params today.

This deliberately runs counter to `CLAUDE.md`'s existing "Server-driven tables" principle (pagination for Admin's queue and Centro's OS table should eventually go through Rails query params, not client-side filtering of a fully-fetched list) — confirmed with Talles as an intentional, temporary state: build it client-side now, swap to server-driven once the backend supports it. `CLAUDE.md` gets a note recording this explicitly, matching the pattern already used for other real-backend gaps this session (e.g. the admin report upload's no-persistence note).

## A. `Table<T>` component

`src/components/Table.tsx`, generic over row type `T` — same shape convention as the existing generic `SearchSelect<T>` (`src/components/Form/SearchSelect.tsx`).

```ts
interface TableColumn<T> {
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
```

`loadingText` defaults to `'Carregando...'` (identical text across all 4 tables today). `errorText`/`emptyText` are required — every existing table's copy is domain-specific ("Nenhuma filial cadastrada." vs. "Nenhum relatório encontrado." etc.) and stays that way, just supplied as props instead of inline JSX. `pageSize` defaults to `10`.

Rendering order, matching every existing table's current branching exactly: `isLoading` → `isError` → `data.length === 0` → paginated rows. `colSpan={columns.length}` is computed automatically from the `columns` array — this is the specific class of bug (manual `colSpan` drift) this component removes structurally, not just by convention.

## B. Client-side pagination

Always active — no separate opt-in flag, just the `pageSize` prop. The component slices `data` to the current page internally; no query params, no refetch, no interaction with TanStack Query beyond what the caller already passes in as `data`/`isLoading`/`isError`.

Current page is `useState`-tracked but **clamped at render time** against `Math.ceil(data.length / pageSize)`, not reset via an effect — so a `data` array that shrinks out from under the current page (e.g. Centro switching branches, a filter reducing row count) can never strand the view on an empty page; it just falls back to the last valid page automatically on the next render.

A footer renders **only when there is more than one page** (`totalPages > 1`) — today's small tables (Branches, a single center's OS list, a single orthodontist's reports) show no pagination UI at all until they actually grow past `pageSize` rows. Layout: "Mostrando {start}–{end} de {total}" on the left; "Anterior" / "Página {page} de {totalPages}" / "Próxima" on the right, Previous/Next as the existing `Button` component, disabled at the first/last page respectively.

## C. Retrofit across all 4 existing tables

Each page's `<table>...</table>` block (and its hand-rolled loading/error/empty rows) is replaced with a single `<Table columns={...} data={...} getRowKey={...} isLoading={...} isError={...} errorText="..." emptyText="..." />` call. Each page keeps everything surrounding the table untouched — headers, Centro's branch selector and credit banner, the "+ Filial"/"+ Nova Ordem de Serviço" buttons, Admin's dropped "Centro" column decision from the prior real-queue work.

This is behavior-preserving for every existing test in all 4 pages' test suites except the new pagination footer: every current test fixture is well under the default `pageSize` of 10 rows, so no existing test sees the footer and none need to change. The `Table` component itself gets thorough new unit tests (slicing across page boundaries, Previous/Next navigation, boundary-button disabling, footer hidden when `totalPages === 1`, footer shown and correct when it isn't, `colSpan` matching `columns.length` for all three non-row states).

## D. `CLAUDE.md` update

Add a note under the existing "Server-driven tables" bullet (Core Patterns section) recording that all 4 tables currently paginate client-side via the new `Table` component, as a deliberate interim state — no backend endpoint accepts pagination query params yet — to be swapped for server-driven pagination once that support exists, at least for Admin's queue and Centro's OS table (the two the principle already calls out by name).

## Non-goals

No backend changes, no new query-param handling anywhere. No sorting or filtering UI — this is pagination only. No page-size selector in the UI (fixed default of 10, adjustable only via the `pageSize` prop per call site). No changes to any table's existing columns, copy, or surrounding page layout beyond the mechanical swap onto `Table`.
