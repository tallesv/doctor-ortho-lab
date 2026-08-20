# Admin Real Service Orders Queue — Design

## Context

Sub-project 4a explicitly left Admin's queue (`/admin`, "Fila de Solicitações") and detail (`/admin/relatorios/:id`) pages on the mocked `ServiceOrder` domain, on the stated assumption that "no admin backend exists yet." That assumption no longer holds — the real backend exposes a flat, unscoped `GET /service_orders` returning every order across every branch and center, which is exactly what Admin's queue needs. This closes out Service Orders' backend migration: all three roles (Centro, Orthodontist, Admin) will read real data.

This is a small slice: one new unscoped list hook, a rewritten queue table, a route swap for the detail page (reusing the existing `RealServiceOrderDetailPage` component unchanged), and deletion of the mocked `ServiceOrder` domain now that nothing references it anymore.

## A. New unscoped list hook

Add a third hook set to `src/shared/api/RealServiceOrders/index.ts`, alongside the existing branch-scoped and user-scoped ones:

```ts
export const realServiceOrdersHooks = createResourceHooks<RealServiceOrder>('service_orders', {
  entityLabel: 'Ordem de Serviço',
  paramKey: 'service_order',
})
```

No `collectionPath` override, so `useList()` defaults to `createResourceHooks`'s flat fallback — `GET /service_orders` — returning every order, unscoped. `useGet(id)` resolves the same flat `/service_orders/{id}` the other two hook sets already use for detail; this hook set doesn't introduce a new detail behavior, only a new list one.

## B. Rewrite the Admin queue page

`src/pages/Admin/Queue/index.tsx` swaps `serviceOrderHooks.useList()` for `realServiceOrdersHooks.useList()`. Same table shell (loading/error/empty rows, same structure), different columns:

- **Filial** — `os.branch.name`
- **Ortodontista** — `os.orthodontist.name`
- **Ordem de Serviço** — `os.orderNumber`
- **Status** — `getRealStatusLabel(os.status)`, the real 2-state (`sent`/`answered`) label already used by Centro's list — not the mocked domain's 3-state admin label, which no longer has a data source
- **Ver** — links to `/admin/relatorios/${os.id}`

The **Centro column is dropped**. The real `RealServiceOrder`/`branch` shape carries only `documentationCenterId`, never a name — even the real `Branches` domain fakes this today with a hardcoded stub constant. Rather than show fabricated data, the column is removed; Filial already identifies where the order came from.

## C. Route swap for the detail page

In `src/routes/index.tsx`, `/admin/relatorios/:id` mounts `RealServiceOrderDetailPage` (`src/pages/ServiceOrders/RealDetail/index.tsx`) instead of the mocked `ServiceOrderDetailPage`. No changes to that component: its ownership check only restricts the `orthodontist` role, so admin already sees every order unrestricted, and it already hits the same flat `/service_orders/{id}` endpoint. This gives Admin the same read-only "Dados da requisição" view Centro/Orto already have — no "Relatório de Programação" section, since the real backend has no report fields yet (unchanged from 4a's finding).

## D. Delete the now-fully-dead mocked ServiceOrders domain

Once the queue and detail pages point at real data, grep confirms nothing in the app references the mocked domain anymore. Delete it outright, matching the precedent set when Branches went real (commit `2bee888`, which deleted `src/mocks/data/branches.ts` and `src/mocks/handlers/branches.ts` the same way):

- `src/shared/api/ServiceOrders/` (`index.ts` + `index.test.tsx`)
- `src/pages/ServiceOrders/Detail/` (`index.tsx` + `index.test.tsx`)
- `src/mocks/data/serviceOrders.ts`
- `src/mocks/handlers/serviceOrders.ts`
- `src/utils/serviceOrderStatus.ts` + `serviceOrderStatus.test.ts` (`getAdminStatusLabel` and `getCenterStatusLabel` are only used by the deleted Detail page)
- The `ServiceOrder`, `ServiceOrderStatus`, `Dentition`, `PlanningOpinion`, `ServiceOrderFiles`, `CreateServiceOrderInput` exports from `src/@types/ServiceOrder.ts` and their re-exports in `src/@types/index.ts` (the file itself is deleted; `Real*` types in `RealServiceOrder.ts` are untouched)
- `src/mocks/handlers/index.ts` becomes `export const handlers = []`, the same empty-array end state the Branches deletion left behind

## E. Collateral test fixes

Two existing tests depend on pieces being deleted, for reasons unrelated to their actual purpose:

- **`src/shared/api/createResourceHooks.test.tsx`** imports `ServiceOrder` purely as a realistic example shape for generic resource-hook-factory tests — it isn't testing the Service Orders domain itself. Give it a small locally-defined example type instead, so the factory tests no longer depend on a domain type that no longer exists.
- **`src/routes/index.test.tsx`**'s `/admin/relatorios/:id` test currently asserts against `serviceOrdersFixture` (the mocked fixture, imported for `target.id`/`target.branchName`). Update it to use the real backend's raw snake_case shape — the same pattern as `RealDetail/index.test.tsx`'s `RAW_SERVICE_ORDER` fixture — with a local MSW handler for `GET /service_orders/:id`, asserting the same `Assistente Automático - {branch name}` / `Dados da requisição` headings (both pages already use this exact heading text, so the assertions themselves barely change).

## F. New tests for the Admin queue page

Replace `src/pages/Admin/Queue/index.test.tsx` (currently built on the mocked fixture and handlers) with a version backed by a local MSW handler for `GET /service_orders`, following the same raw-snake_case-fixture pattern as `RealDetail`'s test. Cover:

- Loading, error, and empty states (existing table-shell behavior, unchanged in spirit)
- Rows render Filial, Ortodontista, OS number, and the real 2-state status label
- The Centro column is genuinely absent (no documentation-center-name text rendered anywhere on the page)
- "Ver" links to `/admin/relatorios/${os.id}`

## Non-goals

No changes to `RealServiceOrder`'s shape or the branch/user-scoped hook sets. No new detail-page behavior (report upload, status changes) — the real backend still has no report fields or admin-side mutation endpoints for Service Orders. No changes to Centro's or Orthodontist's list/detail pages (4a's work stands as-is). No credit-system changes. No pagination or filtering on the admin queue — matching the current mocked page's scope, which also lists everything unfiltered.
