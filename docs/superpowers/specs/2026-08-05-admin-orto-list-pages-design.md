# Admin & Orthodontist Service Order List Pages — Design

## Context

The Service Order flow (built in the previous session) has a working `ServiceOrder` domain, a shared role-gated OS Detail page (`/admin/relatorios/:id`, `/orto/:id`), and a full Centro-side list + creation flow — but Admin's and Orthodontist's own entry points (`Fila de Solicitações`, `Meus Relatórios`) are still blank `Placeholder` pages. Admin can currently only reach the report-upload action, and Orto can only view a report, by typing a URL directly. This spec closes that gap: two list pages, reusing the existing `serviceOrderHooks`/`createResourceHooks` infrastructure exactly as the Centro list page already does.

Both target routes (`/admin` and `/orto`) already exist, are already role-gated via `ProtectedRoute`, and are already linked from the sidebar (`layout/paths.ts`'s existing `NAV_ITEMS`) — this spec only replaces their `Placeholder` content. No routing or navigation changes.

## A. Domain model: `documentationCenterName`

Denormalized onto `Branch` (the source of truth) and, following the exact precedent already set for `branchName` on `ServiceOrder`, copied onto `ServiceOrder` at creation time — the New Service Order form already has the branch object loaded (it already copies `branchName` from it) and gains one more field to pass through. This keeps both new pages self-contained displays with no client-side join against `/branches`, avoiding the exact class of bug the previous final review caught and fixed for OS Detail's original branch-name lookup (a join that only worked because the mock backend was unscoped).

- `src/@types/Branch.ts`: `Branch` and `CreateBranchInput`... — actually only `Branch` needs `documentationCenterName: string` (Branch creation via the existing NewBranchModal form doesn't collect a Center name today — the mock seed data gets it directly; `CreateBranchInput` is untouched since Branches don't ask for it at creation).
- `src/@types/ServiceOrder.ts`: `ServiceOrder` and `CreateServiceOrderInput` both gain `documentationCenterName: string`, alongside the existing `branchName: string`.
- `src/mocks/data/branches.ts`: both seeded branches get a `documentationCenterName` value (both belong to the same hardcoded center today, so both get the same name — e.g. `'OrtoDoc Imagem'`, matching the prototype's example center name).
- `src/mocks/data/serviceOrders.ts`: the 3 seeded service orders each get a `documentationCenterName` matching their branch's.
- `src/pages/Centro/ServiceOrders/Nova/index.tsx`: the create payload adds `documentationCenterName: branch?.documentationCenterName ?? ''` alongside the existing `branchName: branch?.name ?? ''`.
- `src/mocks/handlers/serviceOrders.ts`'s POST handler needs no change — it already spreads `...input` through, so the new field is carried automatically.
- `src/shared/api/createResourceHooks.test.tsx`'s `ServiceOrder`-shaped generalization-check literals (two of them, same as last session's `branchName` addition) need the new required field added so the file keeps type-checking.

## B. Admin — Fila de Solicitações (`/admin`)

Replaces `AdminQueuePage`'s `Placeholder`. Calls `serviceOrderHooks.useList()` with **no filter** — the existing mock `GET /service-orders` handler already returns every record unfiltered when no `branchId` param is present, so no handler change is needed for Admin's case. Table columns, matching the prototype: Centro (`os.documentationCenterName`), Filial (`os.branchName`), Ortodontista (`os.orthodontistName`), Ordem de Serviço (`os.number`), Status (Admin's real 3-state label via the already-existing `getAdminStatusLabel` — not the Center-facing 2-state one), and a "Ver" link to `/admin/relatorios/{os.id}` (the existing OS Detail route). Loading/error/empty states follow the same pattern as the Centro Service Orders list. No search or status filter in this pass (matches how the Centro list itself was scoped — kept simple, revisit once real data volume justifies it).

## C. Orthodontist — Meus Relatórios (`/orto`)

Replaces `OrtoReportsPage`'s `Placeholder`. Requires one small mock-handler addition: `GET /service-orders` gains a second optional filter, `?orthodontistEmail=`, applied alongside the existing `?branchId=` one (both optional, both narrow the result set when present) — this is a server-driven filter per CLAUDE.md's stated pattern, not a client-side filter of a fully-fetched list. The page reads the signed-in user's email via `useAuth()` and calls `serviceOrderHooks.useList({ orthodontistEmail: user?.email ?? undefined })`. Table columns, matching the prototype and CLAUDE.md's LGPD note that this screen shows no patient info: Centro de Documentação (`os.documentationCenterName`), Ordem de Serviço (`os.number`), Recebido em (`os.createdAt`, formatted), Status (Center-facing 2-state label via the existing `getCenterStatusLabel`, matching the prototype's Orto-facing view), and a "Ver" link to `/orto/{os.id}`. Same loading/error/empty triad as the other list pages.

Since real Firebase sign-in doesn't exist yet, this page will show an empty list for any current test session (no `user.email` to match against, or no seeded order matching it) — that's expected, not something this spec works around. The mocked fixture data should include at least one service order whose `orthodontistEmail` a test can assert against directly (bypassing real auth, the same way every other page's tests already mock `useAuth()`).

## Testing

Follows the established pattern throughout this codebase: TDD per page, MSW-backed RTL tests reusing the real mock handlers/fixtures (not throwaway ones), `resetServiceOrdersFixture()`/`resetBranchesFixture()` in `afterEach` for any test needing a clean fixture state, `vi.mock('@/hooks/auth')` + `vi.mock('@/config/firebase')` for the Orto page's role/email-dependent test (matching the existing pattern from `ProtectedRoute.test.tsx`/OS Detail's test file).

## Non-goals

No search or status filtering on either list (explicitly deferred). No changes to routing or `layout/paths.ts` (both routes and nav links already exist). No real backend integration — everything continues to run on MSW mocks. No handling of the "real Firebase Storage" question — unrelated to this spec.
