# Cadastrar Ortodontista Page — Design

## Context

The orthodontist-account-creation feature (Name/Email/CPF → Firebase account + `POST /users` + password-reset email; see `docs/superpowers/specs/2026-08-20-orthodontist-account-creation-design.md`) currently lives behind a "Criar conta de ortodontista" button on Centro's and Admin's Configurações pages, opening `CreateOrthodontistAccountModal`. This restructures it: the form moves to its own dedicated page, replacing the existing (still-placeholder) "Ortodontistas" nav item/page for both roles, and the now-purposeless Configurações page is removed entirely for all three roles (Centro, Orto, Admin — Orto's was always an unrelated empty placeholder, removed for consistency at Talles's request).

The underlying account-creation logic (`useCreateOrthodontistAccountMutation`, `src/utils/cpf.ts`) is unchanged — this is a UI restructuring, not a change to the Firebase/Rails orchestration, rollback behavior, or backend contract.

## A. Navigation and routing

**`src/layout/paths.ts`:**
- Remove all three `NAV_ITEMS` entries labeled "Configurações" (`documentation_center`, `orthodontist`, `admin`) — the `Settings` icon import becomes unused and is removed too.
- Rename the existing "Ortodontistas" entries for `documentation_center` and `admin` (there is no "Ortodontistas" entry for `orthodontist` — unaffected) to **"Cadastrar Ortodontista"**. Paths stay exactly as they are today (`/centro/ortodontistas`, `/admin/ortodontistas`) — only the label and the page behind it change. Icon stays `Users`.

**`src/routes/index.tsx`:**
- Remove the `/centro/configuracoes`, `/orto/configuracoes`, and `/admin/configuracoes` `<Route>` elements and their now-unused page imports (`CentroSettingsPage`, `OrtoSettingsPage`, `AdminSettingsPage`).
- Replace the `CentroOrthodontistsPage` and `AdminOrthodontistsPage` elements at `/centro/ortodontistas` and `/admin/ortodontistas` with one shared component, imported once and reused for both routes — the same pattern `RealServiceOrderDetailPage` already uses across three route paths in this same file, with no per-role wrapper file.

**`src/layout/getAccessiblePaths.test.ts`:** update the three expected label arrays:
- `documentation_center`: `['Visão Geral', 'Ordens de Serviço', 'Cadastrar Ortodontista', 'Filiais']`
- `orthodontist`: `['Meus Relatórios']`
- `admin`: `['Fila de Solicitações', 'Centros de Documentação', 'Cadastrar Ortodontista', 'Relatórios']`

## B. New shared page, and deletions

**New:** `src/pages/Orthodontists/Cadastrar/index.tsx` (+ `index.test.tsx`) — a new top-level shared folder, mirroring how `src/pages/ServiceOrders/RealDetail/` is already shared across roles rather than duplicated per-role. This is the only new file; everything else in this feature is a deletion or a small edit to existing shared code (`Button`).

**Deleted** (all now-purposeless — content moved or made obsolete by the above):
- `src/pages/Centro/Orthodontists/index.tsx` (today's empty placeholder)
- `src/pages/Admin/Orthodontists/index.tsx` (today's empty placeholder)
- `src/pages/Settings/CreateOrthodontistAccountModal.tsx` + `CreateOrthodontistAccountModal.test.tsx` (superseded by the new page — same form logic, no modal wrapper)
- `src/pages/Centro/Settings/` (both files)
- `src/pages/Admin/Settings/` (both files)
- `src/pages/Orto/Settings/index.tsx` (no test file exists for this one today)

`src/components/Modal.tsx` is untouched — still used by `NewBranchModal` and elsewhere.

## C. Form layout and the new `Button` variant

Page content: a heading (`Cadastrar Ortodontista`, same `<h1 className="text-xl font-semibold ...">` style used by every other page in this app), then the form:

- Nome, E-mail, and CPF fields in a horizontal row: `<div className="flex flex-row gap-4">`, each `Input` wrapped in `flex-1` so the three fields share the row evenly.
- Limpar and Criar Conta in their own row below the fields: `<div className="flex gap-4">`.

This is the first place in the app with two buttons of different visual weight side by side — every existing `Button` usage is a single filled, primary-styled submit action. `src/components/Button.tsx` gets a new `variant?: 'primary' | 'secondary'` prop, defaulting to `'primary'` (so every existing call site — `NewBranchModal`, `CentroBranchesPage`, the old Settings pages, etc. — is unaffected by this change without any edit). `secondary` renders as an outlined/ghost button (border instead of filled background, e.g. `border border-gray-300 bg-transparent text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800`, keeping the same padding/radius/font-weight as the primary variant so the two buttons align visually).

- **Limpar**: `<Button type="button" variant="secondary" onClick={() => reset()}>Limpar</Button>` — resets all fields and clears any inline error (react-hook-form's `reset()`, same mechanism the old modal used on close).
- **Criar Conta**: the existing submit button, `variant="primary"` (the default, so no prop needed), label "Criar Conta" (capitalization matches Talles's request — previously "Criar conta" on the modal), `isLoading` while the mutation is pending, "Criando..." while loading (unchanged from the modal's copy).

## D. Behavior: same hook, one changed outcome

The page reuses `useCreateOrthodontistAccountMutation` (`src/shared/api/Users/useCreateOrthodontistAccountMutation.ts`) and the same `zod` schema (Nome/E-mail/CPF validation, `isValidCpf` refinement) exactly as the modal did — no changes to the mutation, rollback behavior, toast copy, or the `EmailAlreadyInUseError` → inline-email-error handling.

The one behavioral change: there's no modal to close. On success, instead of `onClose()`, the form calls `reset()` in place — the admin/center lands back on a blank form (identical to clicking Limpar), with the success or warning toast (per the hook's `emailSent` result) confirming what happened, ready to create the next account immediately.

## Testing

- **`src/components/Button.test.tsx`**: add a case confirming `variant="secondary"` renders the outlined style and the default (no `variant` prop) still renders the existing primary style — guards every existing call site against an accidental default change.
- **`src/pages/Orthodontists/Cadastrar/index.test.tsx`** (new, replacing the coverage `CreateOrthodontistAccountModal.test.tsx` had): required-field validation, invalid-CPF blocks submission, CPF live-formatting, `EmailAlreadyInUseError` → inline email error, Limpar clears all fields, and a full success path asserting the form is reset (all three fields empty) rather than any modal-close assertion.
- **`src/layout/getAccessiblePaths.test.ts`**: updated per Section A.
- **`src/routes/index.test.tsx`**: update/remove any assertions referencing the deleted Configurações routes or the old per-role Orthodontists pages, and confirm `/centro/ortodontistas` and `/admin/ortodontistas` render the new shared page.

## Non-goals

- No change to the account-creation logic itself (Firebase/Rails orchestration, rollback, CPF validation/masking) — this is a UI restructuring only.
- No orthodontist *list* — this page is creation-only, same scope as the modal it replaces. A future list view, if built, is a separate feature.
- `src/components/Modal.tsx` and its other consumers (e.g. `NewBranchModal`) are untouched.
