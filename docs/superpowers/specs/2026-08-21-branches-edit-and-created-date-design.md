# Branches: Edit Action & Created Date Column

## Problem

The Filiais (Branches) list (`src/pages/Centro/Branches/index.tsx`) currently only supports creating a branch. There's no way to rename an existing branch, and the table doesn't show when a branch was created, even though the API already returns `createdAt` on the `Branch` type.

## Goals

- Let users edit a branch's name from the Filiais list.
- Show each branch's creation date in the table.

## Non-goals

- Editing `documentationCenterName` or `creditBalance` — both are frontend-only stub fields (see `docs/superpowers/specs/2026-08-16-branches-backend-integration-design.md`), not real, editable data.
- A dedicated `/edit` route. No entity in this app has one; edit follows the same modal pattern as create.
- A new date-formatting utility. `createdAt` is a full ISO timestamp from the real API (not a date-only field), so `new Date(branch.createdAt).toLocaleDateString('pt-BR')` is correct as a one-off — the existing `formatDateOnly` util solves a different problem (Rails date-only fields with no time component) and doesn't apply here.

## Design

### 1. Table: new columns

In `src/pages/Centro/Branches/index.tsx`, add two columns to the existing `Table<Branch>`:

- **"Criado em"** — cell renders `new Date(branch.createdAt).toLocaleDateString('pt-BR')`.
- **"Ações"** — cell renders a `Pencil` icon button (`lucide-react`, matching the icon-button pattern already used in `Modal.tsx` and `Navbar.tsx`). Clicking it opens the edit modal for that row's branch.

### 2. New `EditBranchModal.tsx`

A sibling to `src/pages/Centro/Branches/NewBranchModal.tsx`, same shape:

- react-hook-form + zod, single `name` field validated with the same rule as create (`z.string().min(1, 'Informe o nome da filial.')`).
- `Modal` wrapper, title "Editar Filial".
- Props: the `Branch` being edited and `onClose`. When it opens for a branch, the form is pre-filled with `branch.name` (via `reset`/`defaultValues` keyed on the branch).
- Submits via `branchHooks.useUpdate()` — already implemented in the generic resource factory (`src/shared/api/createResourceHooks.ts`), including cache invalidation and success/error toasts. The call is `mutate({ id: branch.id, input: { name: values.name } }, { onSuccess: handleClose })`.
- No new type needed: `useUpdate`'s input type is `Partial<CreateBranchInput>` by default, and `{ name }` already satisfies that.

### 3. List page wiring

Replace the current `isModalOpen: boolean` state in `CentroBranchesPage` with `editingBranch: Branch | null` (`null` = modal closed). The row's edit icon sets `editingBranch` to that row's branch; the modal's close/success handler resets it to `null`. The existing "+ Filial" button and `NewBranchModal` are unchanged.

## Testing

- Unit/component test for `EditBranchModal`: pre-fills name, validates required field, calls `useUpdate` with the right `{ id, input }` shape on submit, closes on success.
- Table test: renders "Criado em" formatted correctly, and an edit action per row that opens the modal for the correct branch.
