# Service Order Flow ("Assistente Automático") — Design

## Context

The Documentation Center role needs its core workflow: submitting a Service Order (OS) for a branch, tracking its status, and viewing the second-opinion report once Admin attaches it. This was previously undocumented beyond a rough sketch in CLAUDE.md's Module Overview; a newer prototype revision ("Doctor Ortho prototype refinement (1)") fully specifies three screens under the "Assistente Automático" branding, now captured in CLAUDE.md's "Service Order Flow" section.

This spec builds all three screens end-to-end against mocked data (MSW), following the exact architecture proven out by the Branches feature: `createResourceHooks` for the domain's CRUD shape, MSW handlers backed by an in-memory fixture, RHF + Zod for forms, the shared `Modal`/`Form/Input` primitives where applicable. No real Rails backend or Firebase Storage integration exists yet — this is scaffolding on top of scaffolding, same as Branches was.

**Three screens, one flow:**
1. **Service Orders** (`/centro/ordens-de-servico`) — branch-scoped list of a Center's OS records, replacing the current placeholder. Not to be confused with `/centro/filiais` (Branch management, already built) or `/centro` (Overview, a separate and lighter page, untouched by this spec).
2. **New Service Order** (`/centro/ordens-de-servico/nova`) — the OS submission form.
3. **OS Detail** (shared component, mounted at `/centro/ordens-de-servico/:id`, `/orto/:id`, `/admin/relatorios/:id`) — read-only request data for everyone, plus an Admin-only report-attachment section.

**Out of scope (confirmed during brainstorming):** real Firebase Storage file upload (all three file fields on the New OS form, and both report files on the Detail page, are fully mocked — tracked as `File` objects locally, never actually uploaded); Admin's and Orthodontist's own list/queue pages (their routes above are reachable by direct URL only, not yet linked from any nav); the branch-selector card redesign (stays a `<select>` dropdown); real backend integration of any kind; branch credit *purchase* — only *consumption* of existing `creditBalance` is in scope.

## A. Domain model & mock data

**File:** `src/@types/ServiceOrder.ts` — revised, not additive. The existing `orthodontistId: string` field doesn't match the real form (which collects the orthodontist's name and email directly, not a picker over pre-registered orthodontists), so it's replaced rather than kept alongside the new fields:

```ts
export type ServiceOrderStatus = 'aguardando_analise' | 'em_analise' | 'concluida'
export type Dentition = 'permanente' | 'mista' | 'decidua'
export type PlanningOpinion = 'ortodontico' | 'orto_cirurgico' | 'ortopedico'

export interface ServiceOrder {
  id: string
  number: string
  branchId: string
  orthodontistName: string
  orthodontistEmail: string
  dentition: Dentition
  planningOpinion: PlanningOpinion
  status: ServiceOrderStatus
  adminChanged: boolean
  files: {
    upperArchScan: string
    lowerArchScan: string
    cephalometric: string
  }
  diagnosticReportUrl?: string
  treatmentPlanReportUrl?: string
  createdAt: string
}

export interface CreateServiceOrderInput {
  number: string
  branchId: string
  orthodontistName: string
  orthodontistEmail: string
  dentition: Dentition
  planningOpinion: PlanningOpinion
  files: {
    upperArchScan: string
    lowerArchScan: string
    cephalometric: string
  }
}
```

A pure helper, `getCenterStatusLabel(status: ServiceOrderStatus): 'Enviado' | 'Respondido'`, maps `aguardando_analise`/`em_analise` → `'Enviado'` and `concluida` → `'Respondido'` — the Center-facing simplification is derived, not a second stored field.

**Mock data** (mirrors `mocks/data/branches.ts` / `mocks/handlers/branches.ts` exactly):
- `src/mocks/data/serviceOrders.ts` — a mutable fixture array seeded with a handful of OS records across at least two branches, at least one with `adminChanged: true` and `status: 'concluida'` (to exercise both the badge and the read-only report view without any manual setup), plus a `resetServiceOrdersFixture()` function.
- `src/mocks/handlers/serviceOrders.ts` — MSW handlers, wildcard-origin path matching as established:
  - `GET */service-orders` — supports an optional `?branchId=` filter.
  - `GET */service-orders/:id`
  - `POST */service-orders` — creates the OS **and** decrements the matching branch's `creditBalance` in `branchesFixture` by 1 (cross-fixture mutation, mirroring what a real backend transaction does).
  - `PATCH */service-orders/:id` — merges whatever fields are sent; this one handler serves both "Centro clears `adminChanged`" and "Admin attaches report" use cases, since both are just partial updates to the same record.
- Registered in `src/mocks/handlers/index.ts` alongside the existing Branches handlers.

**Hooks:** `src/shared/api/ServiceOrders/index.ts` replaces the `.gitkeep`:
```ts
export const serviceOrderHooks = createResourceHooks<ServiceOrder, CreateServiceOrderInput>(
  'service-orders',
  { entityLabel: 'Ordem de Serviço' },
)
```
Plus one hand-written extra, `useSendReportMutation()`, for the Admin-only action — it can't be a generic `useUpdate()` call because it also needs to set `adminChanged: true` and a role-specific success toast ("Relatórios enviados com sucesso.").

## B. Service Orders page (`/centro/ordens-de-servico`)

Replaces the current `Placeholder`. Reads/writes the selected branch via **URL search params** (`?branchId=`), not component state or a new store — shareable, refresh-safe, and avoids introducing cross-component state machinery for what is really just a filter that the New OS and Detail pages also need to read.

- Branch `<select>` populated from `branchHooks.useList()`; defaults to the first branch if no `branchId` param is present.
- Fixed description copy under the header (the "assistente automático" paragraph, verbatim from CLAUDE.md).
- Credits card reading `creditBalance` off the selected branch from the same `branchHooks.useList()` call — no new hook.
- Table via `serviceOrderHooks.useList({ branchId })`: OS number, orthodontist name, sent date, status badge (`getCenterStatusLabel`), a "Não visualizado" badge when `adminChanged`, "Ver" linking to `/centro/ordens-de-servico/:id`.
- "+ Nova Ordem de Serviço" button linking to `/centro/ordens-de-servico/nova?branchId=...`.

## C. New Service Order page (`/centro/ordens-de-servico/nova`)

Full page (not a modal — matches CLAUDE.md's existing "modal for simple forms, full page for real depth" pattern, and this form has real depth: 6 fields + 3 file inputs). Reads `branchId` from the URL search params.

- Title "Assistente Automático - Perfil centro de documentação", subtitle = selected branch name, helper text "Para cada nova solicitação será consumido 1 crédito."
- "Nova Solicitação" section, fields exactly as documented in CLAUDE.md: Nome do Ortodontista*, Email do Ortodontista*, Ordem de Serviço/Número/Registro*, Dentição* (radio: Permanente enabled/default, Mista and Decídua disabled with an "Em Breve" tag), planning-opinion radio (Ortodôntico/Orto-cirúrgico/Ortopédico, all enabled), three file inputs (upper arch scan, lower arch scan, lateral cephalometric radiograph — all required).
- File inputs are plain `<input type="file">` styled to match the prototype's drop-box look. Since upload is fully mocked, only each `File`'s `.name` is read for the submit payload — nothing is actually sent anywhere.
- Zod schema requires all text fields, dentição, planning opinion, and all three files.
- Credit gate: if the selected branch's `creditBalance` is `0`, the "Enviar" button is disabled with an inline "Sem créditos disponíveis nesta filial." message — submission is prevented client-side rather than allowed to fail.
- On submit: `serviceOrderHooks.useCreate()`. `onSuccess` invalidates both `serviceOrderHooks.keys.all` and `branchHooks.keys.all` (so the credits card / branch list re-read the decremented balance) and navigates back to the list.

## D. OS Detail page (shared component, three routes)

One component, `src/pages/ServiceOrders/Detail/index.tsx` — not nested under a role folder since it's genuinely shared — mounted directly at three route entries in `src/routes/index.tsx`: `/centro/ordens-de-servico/:id` (Centro-gated), `/orto/:id` (Orthodontist-gated), `/admin/relatorios/:id` (Admin-gated). No per-role wrapper files; multiple `<Route>` entries import the same component.

- `useParams()` for `id`, `serviceOrderHooks.useGet(id)`, `useAuth()` for `role`.
- Title "Assistente Automático - {branch name}" (branch looked up via `branchHooks.useList()` + the OS's `branchId`), subtitle = orthodontist name · email · OS number.
- "Dados da requisição" section: read-only — dentição, planning opinion, sent date, status, the three attached file names.
- "Relatório de Programação" section, role-gated:
  - **Admin**: two file-select controls (same fully-mocked pattern as New OS), "Enviar Relatórios" disabled until both are selected. On send: `useSendReportMutation()` sets both report URLs, `status: 'concluida'`, `adminChanged: true`.
  - **Centro/Orto**: read-only — the two reports render as links once available (`diagnosticReportUrl`/`treatmentPlanReportUrl` present), otherwise "Aguardando análise" text. No upload controls render at all for these roles (not merely disabled).
- View-clears-badge behavior: a `useEffect`, active only for Centro/Orto roles, fires `serviceOrderHooks.useUpdate({ id, input: { adminChanged: false } })` when the loaded OS has `adminChanged: true` — mirrors the prototype's `onView` handler and clears the badge back on the list.

## E. Testing strategy

Follows the Branches precedent throughout: TDD per component/page; MSW-backed RTL tests using the real mock handlers (not throwaway fixtures) for list/create/detail flows; `resetServiceOrdersFixture()` (and `resetBranchesFixture()` where credit deduction is involved) in `afterEach` for any test that mutates shared fixture state. Behaviors that get dedicated tests beyond basic rendering: the credit-check blocking submission at zero balance, credit deduction actually happening on successful create, the "Não visualizado" badge appearing and then clearing on view, and the role-gated report section (Admin sees upload controls; Centro/Orto see read-only content, with no upload controls present in the DOM at all for those roles).
