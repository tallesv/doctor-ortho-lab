# Service Orders Real Viewing (Sub-project 4a) — Design

## Context

This is the first of four slices of Sub-project 4 ("Service Orders integration"), the last piece of the backend-integration decomposition. Re-scoping this sub-project surfaced that it's substantially bigger than originally estimated: the real backend's Service Order model diverges from the mocked one enough — 2-state status instead of 3, no `adminChanged` flag, no admin-produced report fields, and (per an earlier explicit decision) Admin's entire flow staying on mocks indefinitely — that "integrate Service Orders" isn't a rewire, it's closer to rebuilding the real-facing half of the flow while leaving Admin's mocked demo untouched. That's split into four independent pieces, each its own spec→plan→implementation cycle:

- **4a (this spec): real read-only viewing** for Centro and Orthodontist — the list and detail pages they already have, pointed at real data. No new pages, no new actions.
- **4b:** the Orthodontist's "New Service Order" page — doesn't exist in this frontend today; the real backend's actual creation flow (an orthodontist creates their own OS) has no UI yet.
- **4c:** Centro's "mark answered" action — per the real backend, this is a Centro action (`PATCH /service_orders/:id/status`), not an Admin one; Centro's Detail page has no such action today.
- **4d:** retiring/hiding Centro's now-dead Nova page (Centro-side creation is blocked on a still-missing orthodontist email→id lookup endpoint) and any remaining Admin data-source separation cleanup.

Confirmed before starting 4a: the Centro-side orthodontist lookup endpoint still doesn't exist — Centro-side creation stays out of scope for the whole Sub-project 4 sequence until that endpoint exists, independent of this decomposition.

## A. New real domain, kept separate from Admin's mocked one

A new type and hook set — e.g. `RealServiceOrder` and `realServiceOrderHooks` — targeting the real backend's actual routes:

- `GET /branches/:branchId/service_orders` — Centro-side, branch-scoped list.
- `GET /users/:firebaseId/service_orders` — dual-purpose: the backend infers scope from the `user_type` behind the given `firebaseId` (a Centro gets all their branches' orders, an orthodontist gets their own). Used by both Centro's overall context and Orto's list.
- `GET /service_orders/:id` — flat detail.
- `?status=sent|answered` query filter on both list endpoints.

This is entirely independent of the existing `serviceOrderHooks`/`ServiceOrder`/mock handlers/`src/mocks/data/serviceOrders.ts`, none of which are touched — they keep serving Admin's queue and detail views exactly as today. Real backend field names go through the same `caseTransform` (snake_case→camelCase, `paramKey`/`collectionPath`-style `createResourceHooks` options) built during the Branches integration sub-project — no new transform infrastructure needed, just a new configured instance.

`RealServiceOrder` carries `patientName` (it's present on every real API response regardless), but no component ever reads or renders it — the same LGPD-safe "fetch it, never render it" pattern already established and reviewer-verified during this session's earlier work.

Status becomes a trivial two-value mapping — a new small utility (e.g. `getRealStatusLabel`), not a reuse of the existing 3-state `getCenterStatusLabel`/`getAdminStatusLabel` (which operate on the mock's `ServiceOrderStatus` type and stay exactly as they are, serving only Admin's mocked view):

```
sent     → "Enviado"
answered → "Respondido"
```

No collapsing logic needed — the real backend never had a third, in-between state.

## B. Fork the Detail page

`src/pages/ServiceOrders/Detail/index.tsx` currently serves all three roles from one component reading one hook (`serviceOrderHooks.useGet`). That stops working once Admin and Centro/Orto point at genuinely incompatible backends and shapes. A new, separate detail page component is built against `RealServiceOrder`, read-only, showing: dentição, opinião, status (via `getRealStatusLabel`), and the three exam-file links (same pattern as today — `<a>` per file, distinct labels). No report-upload section at all — that's Admin-only, stays mocked, doesn't exist in this new component.

Routing: `/centro/ordens-de-servico/:id` and `/orto/:id` mount the new real detail page. `/admin/relatorios/:id` keeps mounting the existing (untouched) `ServiceOrderDetailPage`. The existing component stays exactly as it is — no changes to it in this spec at all, including its Admin-specific `AdminReportSection`/`ReadOnlyReportSection`/role-branching logic, since Admin's route no longer shares a component with Centro/Orto.

## C. List pages

`src/pages/Centro/ServiceOrders/index.tsx` and `src/pages/Orto/Reports/index.tsx` swap their `serviceOrderHooks` calls for `realServiceOrderHooks`, matching the real query shape — `branchId` path param sourced the same way Centro's Branches integration already does (`useAuth()`'s `user.uid` → `firebaseId`, branch selection via the existing `useSearchParams` pattern), `firebaseId` for Orto (already established during the Login/sign-out work — `useAuth()`'s `user.uid`).

Two content changes from the mocked version:
- **The "Não visualizado" badge is removed from Centro's list.** No `adminChanged` field exists on the real backend at all — this was always going to be Sub-project 4's problem to resolve, per the design established when Branches was integrated.
- **`documentationCenterName` on Orto's page becomes the branch name instead** (`os.branch.name`, already present on every service order response). The real API has no cheap way to surface the parent documentation center's name from a list response — only a single `GET /branches/:id` call returns the nested `documentation_center` object, and doing that per distinct branch in a list would mean N+1 requests. Given there is only one real documentation center in the system today, this loses little practical information and avoids that cost. The column header itself changes from "Centro de Documentação" to "Filial", matching what the value actually represents now.

Both pages keep their existing loading/error/empty-state patterns and credits-banner behavior (Centro's — unaffected, still decorative, still sourced from `branchHooks`) unchanged.

## Non-goals

No creation of any kind (Sub-project 4b). No "mark answered" action (4c). No changes to `src/pages/Centro/ServiceOrders/Nova/index.tsx` (4d will address it once Centro-side creation's blocker is resolved or the page is retired). No changes to any Admin page, `serviceOrderHooks`, `src/mocks/handlers/serviceOrders.ts`, or `src/mocks/data/serviceOrders.ts`. No credit-system changes.
