# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository. This repo is the **Documentation Centers module** — a new frontend that integrates with the existing Doctor Ortho Rails backend as a namespaced module.

## Module Overview

Documentation Centers are a new type of user/service provider: diagnostic imaging/documentation labs that serve orthodontists. Main flow:

1. A Documentation Center has N **branches**. Credits are **not** per-branch — each Documentation Center *account* has one credit balance (the real, shared `credit_amount` field on the User model, the same one the main Doctor Ortho product already spends against for its own paid-report flow), and creating an OS from any of that account's branches costs 1 credit from that single balance. *(Until 2026-09-17 this was a hardcoded, always-100, never-decrementing client-side stub — `src/@types/Branch.ts`'s `creditBalance` field never reflected anything real. Resolves Open Decisions #3/#4.)*
2. The Center pre-registers an orthodontist by providing email + date of birth; the system automatically creates an account (email invite) if one doesn't already exist. *(This flow's mutation, `useUserPreRegisterMutation`, has no UI consumer anywhere in the app and remains unused. A second, separate, actually-implemented account-creation flow now exists — the "Cadastrar Ortodontista" nav item (Centro/Admin, its own page, not a Settings page), Name/Email fields, frontend-driven Firebase Auth creation plus `POST /users` — see Open Decision #10. Don't conflate the two: this item describes the older, still-dormant email+dateOfBirth flow only.)*
3. The Center uploads files (X-rays, photos, models) associated with a **Service Order (OS)**, linking them to the correct orthodontist.
4. Files are **not immediately visible to the orthodontist**. The Dr. Orto admin team downloads the files, analyzes them, generates a PDF report, and makes it available on the Admin queue/OS Detail pages the orthodontist now also has access to (see "Auth & Roles") — there is no longer a separate orthodontist-only "Reports" page. *(Confirmed against the real backend contract: it's actually the orthodontist — not the Center — who uploads their own exam files when opening an OS. Given that, the OS Detail page's read-only "attached files" links, present for both roles per the Service Order Flow section below, stay visible to the orthodontist too — they're re-downloading their own submission, not gaining access to someone else's. This item's "not visible" framing was written before that backend contract existed and refers specifically to the derived PDF report, not the raw exam files.)*
5. **Patient data**: Service Orders carry a real patient name and age (`patient_name`/`age`), collected on Centro's "New Service Order" form and shown on the OS Detail page (`RealServiceOrderDetailPage`, now shared by both roles — Centro and Admin, the latter including every orthodontist/dentist-type user — see "Auth & Roles") rather than omitted from the UI. **Update 2026-09-15:** the form now also resolves a real `patient_id`: the Center either selects an existing patient (owned by the selected orthodontist) via a search-select, or creates a new one inline — both paths resolve to a real Patient record on the main backend via `POST /users/:firebaseId/patients` (mirroring an existing pattern in the sibling `doctor-ortho` repo), and its id is sent as `patient_id` alongside the existing `patient_name`/`age` fields. Access control there is uneven: neither `admin` nor `documentation_center` has any ownership check, so either can view any order by editing the URL — the orthodontist-specific ownership check that used to restrict this was removed once orthodontists became admins (docs/superpowers/specs/2026-09-14-merge-orthodontist-into-admin-design.md). This is possible because the detail endpoint is fetched unscoped and — per "Auth & Roles" — the backend does no server-side auth verification at all. As with the rest of this module, client-side checks here are a convenience, not a real boundary; see Open Decision #8. (Earlier revisions of this module avoided collecting real patient data entirely; that changed once the real backend's contract required it.)
6. **Buying credits**: a Documentation Center can add to its account's credit balance from `/centro/creditos`, choosing between three packages — 400 (R$ 10.000,00), 800 (R$ 20.000,00), or 1200 (R$ 30.000,00) credits, a flat R$25/credit — charged via PagSeguro's browser SDK (card data encrypted client-side, raw PAN/CVV never reach this app's backend) and `POST /users/:firebaseId/orders` (same contract as the sibling `doctor-ortho` product's own credit-purchase flow; confirmed the backend endpoint has no `user_type` restriction). A `201` response does not by itself mean the charge succeeded — the returned order's `status` (`PAID`/`DECLINED`/other PagSeguro statuses) is the real signal, and only `PAID` actually increments `credit_amount` server-side. **Update 2026-09-25:** the shared User model also has an admin-editable `discount` field (a 0–100 percentage, confirmed via doctor-ortho's `EditUserModal`/`AddCreditsModal` — not present in this app's local `doctor-ortho-api` checkout, which is stale relative to what's actually deployed) — `useUserCreditQuery` now also returns it, and `BuyCreditsModal` applies it client-side to whichever package's price is selected (`quantity` stays the package's full amount; only the charged `value` is reduced), mirroring doctor-ortho's own order of operations exactly. **Update 2026-09-28:** the single fixed package became three (`CREDIT_PACKAGES` in `BuyCreditsModal.tsx`), selected via a radio-card group built from scratch (native radio inputs + Tailwind, no library — this is not an extension of the `react-credit-cards-2` exception noted under "UI Guidelines" below, which stays scoped to just the card preview). See Open Decision #14 for a real, pre-existing pricing-trust gap this flow (now including package choice and the discounted value) does not fix.

Two roles interact with this module: **Documentation Center** and **Admin** (orthodontist/dentist-type users resolve to Admin — see "Auth & Roles").

## Relationship to the Doctor Ortho monolith

Backend: same Rails app as the main Doctor Ortho product, extended with a namespaced module (e.g. `DocumentationCenters::`), not a separate service — see "Auth & Roles" below for an open question this raises.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | React + TypeScript + Vite |
| Routing | React Router v7 |
| Server State | TanStack Query |
| Client State | useState/useReducer by default; Zustand only if cross-component shared client state is actually needed |
| Forms | React Hook Form + Zod |
| HTTP Client | Native `fetch`, wrapped by TanStack Query hooks |
| Auth & Storage | Firebase (Auth + Storage) |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`, CSS-first config, no `tailwind.config.js`) |
| i18n | `i18next` + `react-i18next` (config in `src/config/i18n.ts`) |
| UI Components | Build from scratch with Tailwind |

## Development Commands

```bash
npm run dev           # Start dev server (Vite)
npm run build         # Type-check (tsc) then build
npm run lint          # ESLint — zero warnings tolerance
npm test              # Run tests
npm run test:watch    # Watch mode
npm run test:coverage # Coverage report
```

## Project Structure

```
src/
├── @types/           # Global TypeScript interfaces (DocumentationCenter, Branch, RealServiceOrder, etc.)
├── assets/           # Static assets (logo, etc.)
├── client/
│   └── api.ts        # fetch wrapper (env-aware baseURL)
├── config/
│   ├── firebase.ts   # Firebase initialization
│   └── i18n.ts       # i18next setup (language detection, document lang)
├── hooks/
│   ├── auth.tsx       # Auth context + useAuth hook (Firebase session)
│   └── useTheme.tsx   # Light/dark mode
├── layout/
│   ├── DefaultLayout/       # Sidebar + navbar (authenticated pages)
│   ├── LoginLayout.tsx
│   ├── paths.ts              # Sidebar nav items (label, path, icon, roles)
│   └── getAccessiblePaths.ts # Filters paths by role
├── routes/
│   ├── index.tsx         # All route definitions
│   └── ProtectedRoute.tsx
├── shared/api/            # TanStack Query hooks, one folder per domain
│   ├── DocumentationCenters/
│   ├── Branches/
│   ├── ServiceOrders/
│   ├── Users/             # reused — orthodontist pre-registration/lookup
│   ├── Patients/          # bespoke hooks (usePatientsQuery, useCreatePatientMutation),
│   │                      # not createResourceHooks-based — the real endpoint's body is
│   │                      # flat/unwrapped, same reasoning as useCreateBranchServiceOrder
│   └── CreditOrders/      # bespoke hooks for the PagSeguro-backed buy-credits flow
├── locales/           # UI strings: {pt-BR,en,es}/<namespace>.json (auth, serviceOrders, branches, credits, orthodontists, admin, common)
├── pages/             # Page components (one folder per route)
├── components/        # Reusable UI components
│   └── Form/          # Input, Checkbox, etc.
└── utils/             # Helpers: Firebase upload/delete, formatting
```

## Key Entry Points

| Task | Start Here |
|------|------------|
| Add a new route | `src/routes/index.tsx` + `src/layout/paths.ts` |
| Add a new API domain | `src/shared/api/<Domain>/` |
| Modify auth logic | `src/hooks/auth.tsx` |
| Add a sidebar link | `src/layout/paths.ts` |
| Change role access | `src/layout/getAccessiblePaths.ts` + `ProtectedRoute.tsx` |

## Core Patterns

### Data Fetching

Every API domain in `src/shared/api/<Domain>/` exports:
- `useXQuery` — read hooks (`useQuery`)
- `useXMutation` — write hooks (`useMutation`) with cache invalidation and toast feedback

### Auth & Roles

Confirmed: Documentation Center is a top-level `user_type` value on the existing `User` model (`user_type: 'documentation_center'`), alongside the main app's other clinic-side types (`dentist | manager | medic | staff | auxiliar | aluno`). Admin is a separate, manually-set boolean (`admin: true`) on the user record, independent of `user_type`, and always takes priority when set. Role is resolved via `GET /users/:firebaseId` (see `src/hooks/auth.tsx`'s `mapUserRecordToRole`) — not a Firebase ID token custom claim; the backend does not set one.

**Orthodontist/Admin merge (2026-09-14):** `user_type: 'dentist'` now maps directly to the `admin` role (`mapUserRecordToRole` returns `'admin'` for it), not a separate `orthodontist` role — this app's `Role` type only has `'documentation_center' | 'admin'`. This is a deliberate product decision (every orthodontist gets full admin access — every Service Order across every center, not just their own), not a backend contract change: `user_type: 'dentist'` still means the same thing everywhere else (order creation, `useOrthodontistsQuery`'s search-select filter). See `docs/superpowers/specs/2026-09-14-merge-orthodontist-into-admin-design.md`.

Confirmed: the backend does not verify the Firebase ID token server-side — every endpoint identifies its subject purely by a `firebaseId`/`:id` path or body parameter, trusting the client entirely. `ProtectedRoute`'s own security comment already documents this as a client-side-only convenience rather than a real boundary; this is now confirmed as the actual backend behavior for this module, not a hypothetical open question.

Profile `locale` is synced by `src/hooks/useSyncUserLocale.ts` (called from `AuthProvider`) and shared with doctor-ortho; `api()` sends it as `X-Locale`.

### Routing Groups

| Group | Layout | Guard |
|-------|--------|-------|
| `/login`, `/sign-up` | LoginLayout | Public |
| `/home` (shared landing page, listing each role's accessible pages) | DefaultLayout | Both roles |
| `/centro/*` (Service Orders, Cadastrar Ortodontista, Branches, Créditos) | DefaultLayout | Documentation Center role |
| `/admin/*` (Fila de Solicitações, Centros de Documentação, Cadastrar Ortodontista, Reports) | DefaultLayout | Admin role (includes dentist-type/orthodontist users — see "Auth & Roles") |

### State Management

| State Type | Solution |
|-----------|----------|
| Server / async data | TanStack Query |
| Form state | React Hook Form + Zod |
| Auth + theme | Context API |
| Local UI state | useState/useReducer |
| Shared cross-component client state (if needed) | Zustand |

## UI Guidelines

- Use **Tailwind CSS v4** as the primary and only styling solution. Build components from scratch — no component library. **Deliberate exception (2026-09-24):** `react-credit-cards-2` is used for the live card preview on the buy-credits form (`src/pages/Centro/Credits/BuyCreditsModal.tsx`) — a from-scratch version was built first and worked, but Talles tested both and preferred the library's visual/UX polish (live brand detection, flip animation). This is the only external UI dependency in the app; its own compiled CSS (`react-credit-cards-2/dist/es/styles-compiled.css`) is imported directly in that one file rather than restyled with Tailwind. Don't treat this as license to reach for other UI libraries — it was a one-off, explicitly requested trade after comparing both options.
- UI text lives in `src/locales/{pt-BR,en,es}/` (pt-BR is the default and the source of truth for keys); every new string needs all three. `noHardcodedPortuguese.test.ts` guards it.
- **Design reference:** `Dr_Orto_Prototype_dc.html` + `LogoDrOrtho.png` — not any earlier teal/gold mockup. Key tokens:
  - Logo gradient: `linear-gradient(45deg, #123fcb 0%, #00b7f2 100%)`; wordmark "Doctor" `#2563eb` + "Ortho" `#0ea5e9`
  - Primary action color: `#0ea5e9`
  - Light theme: page bg `#f3f4f6`, surface `#ffffff`, border `#e5e7eb`, text `#111827`/`#6b7280`
  - Dark theme (must be supported): page bg `#111827`, surface `#1f2937`, border `#374151`, text `#f3f4f6`/`#9ca3af`
  - Font: system sans-serif stack only (`ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`); OS codes in `ui-monospace, SFMono-Regular, monospace`
  - Status colors: aguardando análise = gray, em análise = amber (`#f59e0b`/`#fef3c7`), concluída = green (`#10b981`/`#d1fae5`)

## Imports

Path alias `@/` maps to `src/`. Use it for all non-relative imports.

## CRUD Architecture Patterns

This is fundamentally a CRUD app — avoid over-engineering it. The patterns below are the ones worth applying; everything else can stay conventional until a specific screen proves it needs more.

- **Resource hook factory:** all domains (DocumentationCenters, Branches, ServiceOrders) share the same list/get/create/update/delete shape. Write one `createResourceHooks(resource, api)` factory instead of hand-rolling `useXQuery`/`useXMutation` per domain — adding a new entity should be a ~20-minute task.
- **Centralized query keys per domain:** e.g. `serviceOrderKeys.list(filters)`, `serviceOrderKeys.detail(id)`. Never build ad-hoc key arrays inline — inconsistent keys are the main cause of stale-table bugs with TanStack Query.
- **Modal/drawer for simple forms, full page only for real depth:** Branch creation → modal from the list. Service Order detail (files, status history) → its own page. (Deliberate exception, 2026-08-21: orthodontist account creation was moved from a modal to its own page — "Cadastrar Ortodontista" — per the project owner's explicit request, despite being a simple form. The in-place form-reset-on-success there suits batch creation, i.e. creating several accounts in a row, better than a modal would. This doesn't invalidate the general convention for other simple forms.)
- **One Zod schema per entity, shared between create and edit** (e.g. `schema.partial()` for edit), instead of two schemas that drift apart over time.
- **Optimistic updates only where latency is actually felt:** apply to high-frequency actions like OS status changes; skip it for rare actions (e.g. creating a branch) — the rollback complexity isn't worth it there.
- **Decouple file upload from the Rails mutation:** upload to Firebase Storage first via its own `useFileUpload` hook (own loading/error state), then send the resulting path to Rails as a separate mutation. Don't merge both into one mutation — they fail independently and the UI needs to reflect that.
- **Role-based UI, not just role-based routes:** `ProtectedRoute` covers page access; use a `useRole()` hook + `<RoleGate roles={[...]}>` wrapper for conditionally showing/hiding actions (e.g. only Admin can attach a final report), instead of scattered inline role checks.
- **Server-driven tables:** pagination/filtering/sorting for the Admin queue and Center's OS table go through Rails query params, not client-side filtering of a fully-fetched list. Filters become part of the query key naturally. **Current state:** no backend endpoint accepts pagination query params yet, so all three tables in the app (Admin's queue, Centro's OS list and Branches list) paginate entirely client-side via the shared `Table` component (`src/components/Table.tsx`, `pageSize` prop, default 10) — a deliberate interim step, to be swapped for server-driven pagination (at least for the two tables named above) once that backend support exists.

## Pacientes do centro

Registro único de pacientes do centro (`documentation_center`), no menu como "Pacientes" (primeiro item). Rotas: `/centro/pacientes` (lista + busca por nome/CPF), `/centro/pacientes/novo`, `/centro/pacientes/:id` (ficha; abas "Dados paciente" e "Documentação" ativas, "Ficha clínica/anamnese" desabilitada com "Em breve"). Código em `src/pages/Centro/Patients/`; hooks em `src/shared/api/CenterPatients` (`useCenterClinicQuery`, `useCenterPatientsQuery`, `useCenterPatientQuery`, create/update mutations, `lookupPersonByCpf`). Toda chamada leva `acting_user_firebase_id` na query (o backend identifica o ator por ela); a clínica é a pessoal da conta (`GET /clinics`, menor id) e conta sem clínica vê "Conta sem clínica, fale com o suporte". As telas de Ordem de Serviço continuam ativas e inalteradas até a etapa 3 do projeto.

**Aba Documentação** (`Ficha/documents/`, hooks em `src/shared/api/PatientDocuments`): sub-abas por categoria (fotografias, radiografias, tomografias, escaneamento, relatórios, laudos), seletor de data de inclusão, quadrados por posição (`documentSlots.ts`) e upload via `useDocumentUpload` (Storage, depois um POST). Relatórios é somente leitura para o centro (`READ_ONLY`). "Hoje" usa a data local (`todayDateOnly`), nunca `toISOString`.

**Destinatários por data** (`RecipientsRow`, hooks em `src/shared/api/DocumentShipments`): "Enviar a cirurgião dentista" cria `document_shipments` por data; a API copia os documentos da data para a ficha do dentista, e remover um destinatário mantém o que já foi enviado. No cadastro, "Clínica do dentista" (`requesting_dentist_clinic_id`) só aparece com mais de 1 clínica.

## Service Order Flow ("Assistente Automático")

Confirmed against the prototype revision in "Doctor Ortho prototype refinement (1)" (supersedes the earlier revision referenced in UI Guidelines). This flow is branded "Assistente Automático" in the UI and lives entirely under the Documentation Center's `/centro/*` routes, scoped to whichever branch is currently selected.

**Status: fully real for both roles (Service Orders backend migration, complete):** Centro's and Admin's list/detail pages all read real backend data (`src/shared/api/RealServiceOrders/`, `src/pages/ServiceOrders/RealDetail/`) — there is no more mocked `ServiceOrder` queue or detail page anywhere in the app. The mocked domain (types, hooks, and its dedicated `src/pages/ServiceOrders/Detail/` page) was deleted once Admin's queue moved onto the same real data. The bullets below still describe the shape of the old mocked flow in places; concrete divergences from it: the "Não visualizado" badge no longer exists anywhere (it depended on the deleted `adminChanged`/`useMarkServiceOrderViewed` mechanism, which was mock-only); status is the real backend's genuine 2-value `sent`/`answered` field surfaced via `getRealStatusLabel`, not a derivation from a 3-state mock field; and OS Detail now has a "Relatório de Programação" section for every role: Admin (which every orthodontist/dentist-type user now resolves to) can send or replace two report files on any order — "Relatório do Sumário" (`report_summary_url`) and "Alternativa do Plano de Tratamento" (`report_url`) — each uploaded to Firebase Storage then persisted onto the real `ServiceOrder` via the existing generic `PATCH /service_orders/:id` (`EditableReportSection`, `EditableFileSlot`), with the previous file deleted from Storage after a successful replace; Centro sees a read-only version (`ReportSection`) showing a link to each sent report or "Aguardando envio" for ones not yet sent. Sending the second report also flips `status` to `answered` as a side effect (resolves the former Open Decision #9; see Open Decisions). Centro's "+ Nova Ordem de Serviço" button posts to the real backend (`POST /branches/:branchId/service_orders`, via `useCreateBranchServiceOrder` in `src/shared/api/RealServiceOrders/`) — the request identifies the orthodontist by their real `orthodontist_firebase_id` (taken directly from the orthodontist selected via the searchable select), not by email. `service_order.patient_name` and `service_order.age` are real patient data, collected directly on this form (see Module Overview's "Patient data" item).

**Service Orders (`/centro/ordens-de-servico`)** — not the same page as `/centro/filiais` (Branch management CRUD, already built). (The `/centro` Overview/"Visão Geral" placeholder page and its nav item were removed 2026-09-15 — Centro now lands on the shared `/home` page instead; see "Routing Groups" above.) This page shows:
- A branch selector (currently a `<select>`/dropdown in the prototype; a card-based redesign showing per-branch update indicators is wanted but explicitly **deferred** — see Open Decisions).
- Fixed description copy under the page header: *"O assistente automático receberá a documentação e fornecerá uma segunda opinião sobre o diagnóstico, bem como sobre as possibilidades de abordagens e diagnósticos exclusivamente ortodônticos."*
- A credits-remaining summary for the Documentation Center account (account-level balance, independent of which branch is selected).
- A table of Service Orders for the selected branch, each showing OS number, orthodontist, sent date, and status. (Historical/mocked-flow description: status shown to the Center used to be simplified to only two values, "Enviado" or "Respondido," derived client-side from a 3-state mock `ServiceOrderStatus` — `aguardando_analise` + `em_analise` → "Enviado", `concluida` → "Respondido". That mock field no longer exists; the real list reads the backend's genuine 2-value `sent`/`answered` status directly via `getRealStatusLabel` — see the status note above.)
- ~~A "Não visualizado" badge on any row where Admin has modified the OS since the Center last opened it. Opening the OS detail clears the badge for that row.~~ This badge, and the `adminChanged`/`useMarkServiceOrderViewed` mechanism behind it, no longer exist anywhere in the app — it was part of the mocked domain and was deleted along with it; see the status note above.

**New Service Order (full page, not a modal — enough fields/depth to justify it, consistent with the existing "modal for simple forms, full page for real depth" pattern)**:
- Title: "Assistente Automático - Perfil centro de documentação"; subtitle: the selected branch name; helper text: "Para cada nova solicitação será consumido 1 crédito."
- Section "Nova Solicitação" with fields: Ortodontista* (searchable select, populated from `GET /users` and filtered client-side to `user_type: 'dentist'` — the endpoint has no server-side filter), a "Paciente" toggle (**added 2026-09-15**: default mode shows a `SearchSelect` of the selected orthodontist's existing patients — populated from `GET /users/:firebaseId/patients`, disabled until an orthodontist is chosen; "+ Cadastrar novo paciente" switches to inline Nome do Paciente*/Idade do Paciente* fields plus a new required Sexo* radio group (Masculino/Feminino), needed because patient creation requires gender), Ordem de Serviço / Número / Registro* (text), Dentição* (radio: Permanente / Mista / Decídua — only "Permanente" is enabled today, "Mista" and "Decídua" are disabled with an "Em Breve" tag), planning-opinion radio "Selecione a opção de opinião de planejamento desejada (apenas pacientes na dentição permanente completa)" (Ortodôntico / Orto-cirúrgico / Ortopédico), three file-upload fields — upper arch scan, lower arch scan, and lateral cephalometric radiograph (all required) — plus an "Imagens Adicionais" fieldset with three `accept="image/*"` fields (Imagem Panorâmica = `image1`, Fotografias Faciais = `image2`, both required; Fotografias Intraorais = `image3`, optional — `src/utils/imageFields.ts`'s `IMAGE_FIELDS`, shared with the OS Detail read-only display below; required since 2026-10-02, previously all three were optional generic "Imagem 01/02/03"). Moved here 2026-09-15 from the OS Detail page's admin-only post-creation upload flow — see Open Decision #11's update.
- Any image actually attached is uploaded to Firebase Storage (`service-orders/{branchId}/{uuid}-{filename}`, same flat convention as the three required exam files — there's no service order id yet at this point) before the create request, and its URL sent as `image1`/`image2`/`image3` directly in the same `POST /branches/:branchId/service_orders` body as the other fields (the optional `image3`, if left blank, is simply omitted from the body, not sent as null).
- "Enviar" button: on click, check the Documentation Center account has ≥1 credit available before allowing submit, then deduct exactly 1 credit on successful send.

**OS Detail (its own page, per the existing pattern)** — both roles mount the same `src/pages/ServiceOrders/RealDetail/index.tsx` against real data: Centro (`/centro/ordens-de-servico/:id`) and Admin (`/admin/relatorios/:id`, also used by dentist-type users since the 2026-09-14 orthodontist/admin merge). Same layout for both roles, top to bottom (order changed 2026-10-09 per client request, see `specs/2026-10-08.md` #1): a "Voltar" link, the title/subtitle, "Relatório de Programação" (content differs by role — see below), "Dados da requisição", then "Imagens".
- "Voltar" (`src/components/BackLink.tsx`, a router `<Link>` styled like the `secondary` Button, top of the page only — deliberately no bottom copy): a fixed target, never `navigate(-1)`, so it works when the OS was opened from a shared link/new tab. Centro → `/centro/ordens-de-servico?branchId={os.branchId}` (the OS's own branch is reselected on the list); Admin → `/admin` (Fila de Solicitações; queue page/sort state is not preserved). Also shown on the load-error state (Centro then goes to the bare `/centro/ordens-de-servico`, since the branch is unknown); not shown while "Carregando...". The sidebar "Ordens de Serviço" link is unchanged and still drops the branch.
- Title: "Assistente Automático - {branch name}"; subtitle: orthodontist name · email · OS number.
- Section "Relatório de Programação": on Admin's view (`EditableReportSection`, `src/pages/ServiceOrders/RealDetail/EditableReportSection.tsx`, composed of two `EditableFileSlot`s), each of the two reports — "Relatório do Sumário" and "Alternativa do Plano de Tratamento" — can be sent or replaced independently (never a combined submit): a file uploads to Firebase Storage at `service-orders/{branchId}/{serviceOrderId}/reports/{uuid}-{filename}`, then its URL is persisted onto the service order via `PATCH /service_orders/:id`; replacing an already-sent report deletes the old Storage file afterward (best-effort). Sending the second report also sets `status: 'answered'`. Centro sees a read-only `ReportSection` instead — always rendered, showing a link per sent report or "Aguardando envio" for ones not yet sent. Both roles keep the report label as a heading (uppercase on Centro) and use descriptive link text from `REPORT_FIELDS[].linkText` (`reportFields.ts`) instead of "Ver arquivo": "Clique aqui para baixar o arquivo do relatório" (`reportSummaryUrl`) and "Clique aqui para ver o plano alternativo" (`reportUrl`); the accessible name is "{linkText} ({label})" (`reportLinkAriaLabel`). Links still open in a new tab — "baixar" does not force a download (Firebase download URLs are cross-origin, so `download` is ignored; forcing it would need Storage `Content-Disposition` metadata — deliberately not done, spec D6).
- Section "Dados da requisição": read-only display of everything submitted on the New Service Order form (nome do paciente, idade, dentição, opinion, sent date, status via `getRealStatusLabel`, attached exam files). The three exam files ("Arco superior", "Arco inferior", "Telerradiografia") are deliberately quiet, secondary links (`FileLink variant="subtle"`, no 📎 emoji); one whose URL is null/empty is not rendered at all.
- Section "Imagens": read-only for both roles (`ReadOnlyImagesSection`, `src/pages/ServiceOrders/RealDetail/ReadOnlyImagesSection.tsx`) — always rendered, showing a "Ver arquivo" link per sent image (`aria-label="Ver arquivo: {label}"`) or "Aguardando envio" for ones not yet sent (orders created before 2026-10-02, when only optional images existed, can still show any of the three as pending). Since 2026-09-15 (see Open Decision #11's update) images are collected only on the New Service Order form; there is no more admin-only post-creation upload/replace flow here — the former `ImagesSection.tsx` (Admin's `EditableFileSlot`-based editor) was deleted.
- File links: every file link on this page is a `FileLink` (`src/components/FileLink.tsx`) — `<a target="_blank" rel="noreferrer">` with a visible focus ring. `variant="primary"` (default) is an outlined sky button with a download icon, used for the report and image links so they read as the page's main actions; `variant="subtle"` is a muted text link with a small paperclip icon, used only for the exam files. "Aguardando envio" stays plain gray text, never a link.

## Open Decisions (confirm before implementing)

1. ~~Role model: how does Documentation Center fit into the main app's existing roles?~~ Resolved — see "Auth & Roles" above.
2. ~~Does Firebase ID token verification happen server-side today?~~ Resolved — no. See "Auth & Roles" above.
3. ~~Is there an existing credit ledger mechanism to reuse, or does this module need its own?~~ Resolved 2026-09-17. Reuses the real `credit_amount` field already on the shared User model and already spent against by doctor-ortho's own paid-report flow (`PATCH /users/:firebaseId` with the client-computed decremented value — no dedicated spend endpoint, no atomic server-side decrement, matching doctor-ortho's own accepted tradeoff exactly). See `src/shared/api/Users/useUserCreditQuery.ts` and `useUpdateUserCreditMutation.ts`.
4. ~~Credit pack purchases (250/500) — dedicated screen, or part of an existing billing area?~~ Resolved 2026-09-17: not needed in this module. Since credits are now the same account-level balance doctor-ortho already manages, buying more (if ever needed here) goes through doctor-ortho's own existing purchase flow, not a new screen in this app.
5. Branch registration — its own flow, or part of the Center registration form?
6. Branch selector redesign on the Overview page: dropdown (current prototype) vs. cards with per-branch update indicators (wanted, not yet designed).
7. **Firebase Storage security rules** (backend/infra, not fixable from this frontend): exam files upload to `service-orders/{branchId}/...`, but no server-side data exists to validate that the uploading user actually belongs to that branch — branch membership lives in Rails, and there's no Firestore or custom claim carrying it. The strongest rule achievable today is "any authenticated user may write anywhere under `service-orders/`." Separately, `getDownloadURL()` returns a public bearer-token URL — anyone holding the link can read the file, with no server-side tenant check. Needs either real Storage rules keyed to a verifiable membership claim, or a signed-upload/signed-download flow issued by Rails instead of direct client access to the bucket. Flagged during the file-upload feature's final review; not addressed there since it requires backend/infra changes.
8. **Scoping `GET /service_orders/:id` and `GET /service_orders` to the authenticated principal** (backend/infra, not fixable from this frontend): neither the flat detail endpoint nor the flat list endpoint has a branch-membership or ownership check server-side. A documentation_center user can view any order by editing the URL, not just their own branches' orders (a frontend ownership check used to cover the orthodontist role here, but it was removed once orthodontists merged into the admin role on 2026-09-14 — see "Auth & Roles"/RealServiceOrderDetailPage). The unscoped list endpoint (`GET /service_orders`, called by `realServiceOrdersHooks.useList()` in `src/shared/api/RealServiceOrders/index.ts` to power the Admin queue) returns every order across every branch and center in one request. This became materially more sensitive once the OS Detail page started displaying real patient name and age: the risk widened from one patient record per guessed id to every patient name and age in the system in one request. Needs either server-side scoping by the caller's branch/center membership, or the same kind of signed-access pattern already flagged for Firebase Storage in item 7.
9. ~~Persisting report file URLs on the real `ServiceOrder`~~: Resolved 2026-08-21. The real `ServiceOrder` model now has `report_url`/`report_summary_url` fields; `EditableReportSection` persists each upload's URL via the existing generic `PATCH /service_orders/:id`, deletes the previous file from Storage on replace, and status flips to `answered` once both reports exist. Every role can now view sent reports (`ReportSection` for Centro, `EditableReportSection` itself for Admin, including orthodontist/dentist-type users since the 2026-09-14 role merge) — see the Service Order Flow section above.
10. ~~The orthodontist-account-creation feature's `POST /users` contract (name/email/CPF + Firebase linkage) — confirmed or still assumed?~~ Resolved 2026-08-21 by Talles: the request body is `{ name, email, cpf, firebase_id }` (`firebase_id` is the UID of the Firebase Auth account the frontend just created, snake_case per this backend's convention — see `orthodontist_firebase_id` in `useCreateBranchServiceOrder`, `src/shared/api/RealServiceOrders/index.ts`, for the same pattern). Also confirmed: this endpoint has no invite-email side effect, so there's no risk of it conflicting with — or duplicating — this feature's own `sendPasswordResetEmail` call. (This had been flagged during this feature's final review as a possible conflict with the older pre-register flow described in Module Overview item 2, in case that flow's backend-side auto-invite-email behavior lived on the same endpoint; it doesn't apply here.) See `src/shared/api/Users/useCreateOrthodontistAccountMutation.ts` and `docs/superpowers/specs/2026-08-20-orthodontist-account-creation-design.md` Section A. **Update 2026-08-25:** `cpf` was removed from this contract — the backend no longer requires it. The form, `CreateOrthodontistAccountInput`, and the `POST /users` body now send only `{ name, email, firebase_id }`. `src/utils/cpf.ts` (`formatCpf`/`isValidCpf`) was deleted, since this form was its only consumer.
11. ~~Persisting the 3 OS images on the real `ServiceOrder`~~: Resolved 2026-08-25. The real `ServiceOrder` model now has `image1`/`image2`/`image3` fields (no `_url` suffix, unlike the report fields). `ImagesSection` persists each upload's URL via the existing generic `PATCH /service_orders/:id`, deletes the previous file from Storage on replace, and — unlike reports — never changes `status`; that stays governed entirely by the report section. Every role can now view sent images (`ReadOnlyImagesSection` for Centro, `ImagesSection` itself for Admin, including orthodontist/dentist-type users since the 2026-09-14 role merge) — see the Service Order Flow section above. Note: any image uploaded before this resolution landed is a permanent, unreachable Storage orphan (per the note appended to this item earlier) — this fix does not retroactively recover those. **Update 2026-09-15 (by Talles):** the 3 images moved from this admin-only post-creation upload flow to the New Service Order creation form itself, staying optional. `image1`/`image2`/`image3` are now sent directly in the `POST /branches/:branchId/service_orders` body (assumed, not independently confirmed with the backend, since the same fields were already accepted via `PATCH`) rather than via a separate PATCH after creation. The admin-only `ImagesSection.tsx` (`EditableFileSlot`-based editor) was deleted; OS Detail's "Imagens" section is now `ReadOnlyImagesSection` for every role, with no in-app way to attach or replace an image after creation. `IMAGE_FIELDS`/`ImageField` moved from `src/pages/ServiceOrders/RealDetail/imageFields.ts` to `src/utils/imageFields.ts` since both the creation form and OS Detail now share it.
12. **Privilege-escalation risk from the 2026-09-14 orthodontist/admin merge**: `Cadastrar Ortodontista` (`src/pages/Orthodontists/Cadastrar`, reachable by a `documentation_center` user at `/centro/ortodontistas`) lets a Documentation Center create an orthodontist account for any email it controls, via `POST /users` with body `{ name, email, firebase_id }` — no `user_type` is sent (see `src/shared/api/Users/useCreateOrthodontistAccountMutation.ts`). Before the 2026-09-14 merge, whatever role that account resolved to was scoped-down (`orthodontist`, own-orders-only). Now that `user_type: 'dentist'` resolves straight to `admin` (see "Auth & Roles"), and **confirmed 2026-09-15 by Talles: the backend does default a `user_type`-less new account to `dentist`** — a Documentation Center can mint itself a full-admin account this way today: every Service Order and patient record across every competing center, plus `/admin/centros-de-documentacao`. This is a UI-capability change stemming from the merge, not a new backend hole (per Open Decision #8 the API already trusts any caller) — but it's a real, live product consequence the merge design didn't consider, not just a hypothetical.

    **Decision (2026-09-15 by Talles): keep `Cadastrar Ortodontista` reachable from `documentation_center` for now** — the business may depend on Centers self-onboarding orthodontists, and removing that access is a bigger workflow change than fixing this issue requires. This is deliberately left unmitigated in the interim; the real fix is a backlog item: accounts created via this flow should land in a pending/unprivileged state until an Admin explicitly approves and grants the elevated role, rather than resolving straight to `admin` on creation. Needs its own design pass (spec + plan) before implementation — not a quick patch, since it touches the account-creation contract, the role-resolution function, and likely a new approval UI for Admin.

13. **New cross-tenant PII exposure from patient selection on the New Service Order form** (backend/infra, not fixable from this frontend): the Ortodontista search-select on this form is populated from the already-unscoped `GET /users` (every dentist in the system — see `useOrthodontistsQuery`'s own comment). Since 2026-09-15, selecting *any* orthodontist in that list now also fires `GET /users/:firebaseId/patients` and renders that person's full patient roster (name + age) in a second search-select. Per "Auth & Roles," the backend performs no server-side auth — it trusts the `firebaseId` path parameter alone — so a Documentation Center can browse every patient name and age belonging to every competing practice's orthodontists simply by picking different names in the first dropdown. Same class of problem as Open Decisions #7 and #8 (unscoped endpoints trusted by a client-supplied id), but newly exposed by this feature rather than pre-existing. Needs either server-side scoping of `/users/:id/patients` to a verified relationship between the caller and that orthodontist, or — since the Center legitimately needs to pick among *its own* orthodontists' patients — scoping the orthodontist list itself (`GET /users`) to the Center's own roster, which would close this incidentally. Flagged during this feature's final review; not addressed there since it requires backend/infra changes.
14. **Client-supplied price and quantity on `POST /users/:firebaseId/orders`** (backend/infra, not fixable from this frontend): the backend has no server-side price catalog — `order_params[:quantity]` and `order_params[:value]` come straight from the request body, and `order_params[:value]` is literally what gets charged via PagSeguro (`PagseguroService#build_request_body`'s `charges[0].amount.value`). This predates the 2026-09-23 buy-credits feature (doctor-ortho's own 3-option purchase UI has the identical gap) — this frontend mitigates it only by restricting the choice to a small, fixed set of legitimate packages (`CREDIT_PACKAGES` — 400/800/1200 credits, a flat R$25/credit, never a free-form amount), which narrows but doesn't close the gap: a tampered request via devtools/a proxy can still submit any `quantity`/`value` pair, not just one of the three intended combinations. Needs server-side validation of `value` against a fixed price-per-credit (or a small package catalog) before charging, independent of whatever the frontend sends. Same class of problem as Open Decisions #7/#8/#13 (unscoped/untrusted-input endpoints), flagged during this feature's design rather than its review. **Update 2026-09-25:** the account-level `discount` percentage (see Module Overview item 6) is applied to `value` client-side before this same untrusted-`value` gap — it doesn't introduce a new hole (the backend already trusted `value` outright), but it does mean a tampered request can no longer be caught even by eyeballing "is this exactly R$10.000,00 or one of a few known discounted totals," since any percentage between 0–100 now yields a plausible-looking legitimate value.