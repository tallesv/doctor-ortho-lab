# Orthodontist Report Upload

## Problem

Service orders have two report fields — `reportSummaryUrl` (Relatório do Sumário) and `reportUrl` (Alternativa do Plano de Tratamento) — that only `admin` can upload or replace (`AdminReportSection`, `AdminReportFileSlot` in `src/pages/ServiceOrders/RealDetail/`). Orthodontists and the documentation center currently only see a read-only `ReportSection`. The orthodontist needs the same ability to send and replace both files that admin already has.

## Goals

- Let the orthodontist upload, replace, and cancel a replace for both report files on their own service orders, with the same behavior admin already has (including the existing auto-transition to `status: 'answered'` once both files are set).
- Rename the editable components away from the `Admin*` prefix, since they'll no longer be admin-exclusive.

## Non-goals

- Any change for `documentation_center` — it keeps the current read-only `ReportSection`.
- Any change to the upload/update/delete logic itself — it's already role-agnostic (calls `realServiceOrdersByBranchHooks.useUpdate()`, `useFileUpload`, `useFileDelete`, none of which check role).
- Any new access control beyond what already exists — the ownership check in `RealDetail/index.tsx` (`role === 'orthodontist' && os.orthodontist.firebaseId !== user?.uid`) already restricts an orthodontist to their own orders before this section ever renders.

## Design

### 1. Rename the editable components

- `src/pages/ServiceOrders/RealDetail/AdminReportSection.tsx` → `EditableReportSection.tsx` (same default export name change: `AdminReportSection` → `EditableReportSection`).
- `src/pages/ServiceOrders/RealDetail/AdminReportFileSlot.tsx` → `EditableReportFileSlot.tsx` (`AdminReportFileSlot` → `EditableReportFileSlot`).
- Update the import/usage inside `EditableReportSection.tsx` and update the import in `RealDetail/index.tsx`.
- `reportFields.ts` and the read-only `ReportSection.tsx` are untouched — they're already role-neutral.
- Corresponding test files (e.g. `AdminReportSection.test.tsx`, `AdminReportFileSlot.test.tsx`) get renamed and their internal references updated to match.

### 2. Widen the role check in `RealDetail/index.tsx`

Replace the current admin-only branch (line 141):

```tsx
{role === 'admin' ? <AdminReportSection os={os} /> : <ReportSection os={os} />}
```

with:

```tsx
{role === 'admin' || role === 'orthodontist' ? (
  <EditableReportSection os={os} />
) : (
  <ReportSection os={os} />
)}
```

`documentation_center` is the only role left rendering the read-only `ReportSection`.

### 3. No other changes

`EditableReportSection`'s `handleSend` (upload → update → delete old file → auto-flip status to `'answered'` once both fields are present) and `EditableReportFileSlot`'s upload/replace/cancel UI need no modification — they already only depend on the `os` prop and generic, role-agnostic hooks. Orthodontists get full behavioral parity with admin automatically once they're routed into this section.

## Testing

- Update `RealDetail/index.test.tsx`'s existing role-visibility tests: the `orthodontist` case currently asserts the read-only `ReportSection` renders — change it to assert `EditableReportSection` renders instead (same assertion style already used for the `admin` case). `documentation_center` keeps asserting the read-only section.
- Rename `AdminReportSection.test.tsx` → `EditableReportSection.test.tsx` and `AdminReportFileSlot.test.tsx` → `EditableReportFileSlot.test.tsx`, updating imports/identifiers; no new test cases needed since behavior is unchanged, just renamed.
