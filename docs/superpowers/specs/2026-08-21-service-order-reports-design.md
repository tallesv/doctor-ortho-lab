# Service Order Reports: Persistence & Viewing

## Problem

The real `ServiceOrder` backend now has two report fields — `report_summary_url` (Relatório do Sumário) and `report_url` (Alternativa do Plano de Tratamento). Until now it had neither, so `AdminReportSection` (`src/pages/ServiceOrders/RealDetail/AdminReportSection.tsx`) only uploaded the two files to Firebase Storage and never persisted the resulting URLs — an upload-only placeholder with no way for anyone, including the uploading admin, to ever see a previously sent report again. This is CLAUDE.md's Open Decision #9.

## Goals

- Persist both report URLs on the real `ServiceOrder` once uploaded, via the existing generic update endpoint.
- Let Admin view, send, and independently replace each report file.
- Let the Documentation Center and the Orthodontist view both reports once sent.
- Transition the order's status to `answered` once both reports exist, without a separate status-change action (this also resolves the previously-unstarted sub-project 4c for this specific path).
- Clean up the old file in Storage when a report is replaced.

## Non-goals

- A dedicated "mark answered" action independent of reports (4c as originally scoped) — status now flips as a side effect of both reports being present, not through a separate control.
- Confirmation dialogs before replacing a report — no other mutation in this app (e.g. Branches' edit) has one; replacing a report follows the same pattern.
- Blocking or surfacing errors from the old-file Storage delete — it's a best-effort cleanup after the user-facing replace has already succeeded.

## Design

### 1. Type: two new fields on `RealServiceOrder`

In `src/@types/RealServiceOrder.ts`, add:

```ts
reportUrl: string | null // Alternativa do Plano de Tratamento
reportSummaryUrl: string | null // Relatório do Sumário
```

Both nullable, same as the existing exam-file fields (`upperArch`, `lowerArch`, `profileTeleradiography`) — most orders won't have them set yet.

### 2. Shared field/label config

A small shared constant (new file `src/pages/ServiceOrders/RealDetail/reportFields.ts`) used by both the admin and read-only sections, so the two report labels live in exactly one place:

```ts
export const REPORT_FIELDS: {
  field: 'reportSummaryUrl' | 'reportUrl'
  label: string
}[] = [
  { field: 'reportSummaryUrl', label: 'Relatório do Sumário' },
  { field: 'reportUrl', label: 'Alternativa do Plano de Tratamento' },
]
```

### 3. Persistence: reuse the generic update hook

No new endpoint. `realServiceOrdersByBranchHooks.useUpdate()` already `PATCH`es `/service_orders/:id` with `{ service_order: {...} }` (snake_cased), same as Branches' edit action.

### 4. Send/replace flow, status transition, and cleanup — `AdminReportSection`

`AdminReportSection` changes its props from `{ branchId, serviceOrderId }` to `{ os: RealServiceOrder }` — it now needs both current report URLs and the rest of the order to decide the status transition. It owns one async handler, parameterized by which field is being sent:

```ts
async function handleSend(field: 'reportSummaryUrl' | 'reportUrl', file: File) {
  const oldUrl = os[field]
  const path = `service-orders/${os.branchId}/${os.id}/reports/${crypto.randomUUID()}-${file.name}`
  const newUrl = await uploadFile.mutateAsync({ file, path })

  const otherField = field === 'reportUrl' ? 'reportSummaryUrl' : 'reportUrl'
  const bothPresentAfterThis = Boolean(os[otherField])

  await updateServiceOrder.mutateAsync({
    id: os.id,
    input: {
      [field]: newUrl,
      ...(bothPresentAfterThis ? { status: 'answered' } : {}),
    },
  })

  if (oldUrl) {
    deleteFile.mutate(oldUrl) // best-effort, fire-and-forget — see Non-goals
  }
}
```

Order matters: the old file is only deleted *after* the new URL is durably persisted (upload succeeds, then `PATCH` succeeds), so a failure partway through never leaves the order pointing at a deleted file.

`realServiceOrdersByBranchHooks.useUpdate()` already invalidates the `service_orders` query cache and shows a generic success/error toast — no new toast wiring needed. The invalidation refetches `os` on the detail page, which flows the new URL back down as a prop.

### 5. New `useFileDelete` hook

Added alongside `useFileUpload` in `src/hooks/useFileUpload.ts`:

```ts
export function useFileDelete() {
  return useMutation({
    mutationFn: async (url: string) => {
      await deleteObject(ref(storage, url))
    },
  })
}
```

Firebase's `ref(storage, url)` accepts the https download URL directly (no separately-stored Storage path needed) — same `storage` instance `useFileUpload` already uses.

### 6. Admin UI: independent per-report slots

New `AdminReportFileSlot.tsx` component, one instance per entry in `REPORT_FIELDS`, each fully independent:

- **URL present, not replacing:** a "Ver arquivo" link (opens the file, same `target="_blank"` pattern as the exam-file links on this page) plus a **Substituir** button.
- **URL absent, or mid-replace:** the existing `FileUpload` picker plus a button (**Enviar** when there's no existing URL, **Substituir** when there is) disabled until a file is chosen, and — only when replacing an existing URL — a **Cancelar** link back to the link view.
- Local state: selected `File`, a `replacing` boolean, and pending/error state for its own send. On successful send, local state resets; the slot naturally falls back to the "URL present" view once the parent's `os.<field>` prop updates from the refetch.

`AdminReportSection` becomes a thin wrapper: the "Relatório de Programação" heading plus a two-column grid of `AdminReportFileSlot`s, each wired to `handleSend(field, file)`.

### 7. Read-only UI for Centro and Orthodontist: new `ReportSection`

New `src/pages/ServiceOrders/RealDetail/ReportSection.tsx`, rendered for non-admin roles. Always visible (not gated on any report existing yet), same "Relatório de Programação" heading and two-column layout as the admin version, iterating `REPORT_FIELDS`:

- URL present → "Ver arquivo" link.
- URL absent → "Aguardando envio" text.

### 8. Detail page wiring

In `src/pages/ServiceOrders/RealDetail/index.tsx`, replace the current `{role === 'admin' && <AdminReportSection ... />}` with:

```tsx
{role === 'admin' ? <AdminReportSection os={os} /> : <ReportSection os={os} />}
```

So every role now sees a report section — Admin gets the upload/replace-capable one, Centro and Orthodontist get the read-only one.

## Testing

- `AdminReportFileSlot`: renders link + Substituir when a URL is present; renders picker + Enviar when absent; Substituir → picker → Cancelar returns to the link view; calls `onSend` with the chosen file.
- `AdminReportSection`: on send, calls upload then update with the correct field and (when the other field is already set) `status: 'answered'`; on replace, calls delete with the old URL after the update succeeds; a delete failure doesn't surface as a section-level error.
- `ReportSection`: shows links for set fields, "Aguardando envio" for unset ones.
- `RealDetail/index.test.tsx`: update the two existing role-visibility tests — the `documentation_center` case currently asserts the admin upload UI is *absent*; it now needs to assert the read-only `ReportSection` *is* present instead. Add an equivalent case for `orthodontist`.
