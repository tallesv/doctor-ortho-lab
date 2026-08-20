# Admin Report Upload + Reusable Drag-and-Drop File Upload — Design

## Context

Admin's OS Detail page (`RealServiceOrderDetailPage`, shared by all three roles since yesterday's real-data migration) has no "Relatório de Programação" section at all today — it was deleted along with the mocked `ServiceOrder` domain, since the real backend has no report fields and the admin-only upload UI that used to exist was mock-only (see `CLAUDE.md`'s Open Decisions). This rebuilds that section against real Firebase Storage uploads, explicitly accepting that nothing persists yet — the real backend still has no fields for it, and building the UI now means persistence is a one-line swap once those fields ship, not a from-scratch feature later.

Building this surfaced that the existing file-upload UI (three raw `<input type="file">` fields on Centro's "Nova Ordem de Serviço" page) is worth improving at the same time: this is the second place in the app that needs file selection, and a plain file input has no drag-and-drop, no visible selected-file state beyond the browser's own chrome, and (per Talles) is due for a real component. Both pieces ship together: a new reusable `FileUpload` component, retrofit onto the three existing fields, and consumed by two new fields on the admin report section.

## A. New `FileUpload` component

`src/components/Form/FileUpload.tsx`, alongside the existing `Input`/`SearchSelect` Form primitives, following the same controlled shape `SearchSelect` already established (`value`/`onChange`, not `register`-based) so it plugs into React Hook Form via `Controller`.

```ts
interface FileUploadProps {
  label: string
  value: File | null
  onChange: (file: File | null) => void
  error?: string
  accept?: string
}
```

Renders a dashed-border drop-zone `div`, click-to-browse via a visually hidden `<input type="file">`, a drag-over highlight state, and keyboard operability (`role="button"`, `tabIndex={0}`, Enter/Space opens the picker — same accessibility bar as `SearchSelect`'s combobox). When `value` is set, shows the filename plus a small "✕" remove button (`onChange(null)`); otherwise shows placeholder text ("Arraste um arquivo aqui ou clique para selecionar"). Error text renders the same way `Input`'s does — a red paragraph below, wired via `aria-describedby`.

The component only *selects* a file — it never uploads. Upload timing (batched at form submit vs. immediate) stays the caller's decision, matching how `useFileUpload` is already used today. This keeps `FileUpload` a pure, storage-agnostic form primitive, the same role `Input`/`SearchSelect` already play.

## B. Retrofit Centro's "Nova Ordem de Serviço" (3 existing fields)

`src/pages/Centro/ServiceOrders/Nova/index.tsx`'s three file fields (`upperArchScan`, `lowerArchScan`, `cephalometric`) switch from raw `<input type="file">` + `register(...)` to `<Controller>` + `<FileUpload>`.

This also fixes a real type mismatch the raw input was masking: every field is genuinely single-file, but the Zod schema validates `z.instanceof(FileList)` and the submit handler reads `values.upperArchScan[0]`. The schema changes to `z.instanceof(File, { message: '<same existing message>' })` per field, and the submit handler drops the `[0]` indexing (`values.upperArchScan` is already the `File`). Upload timing is unchanged — still deferred to form submit, still three `useFileUpload` mutations run in parallel via `Promise.all`, same Firebase Storage path convention (`service-orders/{branchId}/{uuid}-{filename}`).

## C. New admin-only report section on OS Detail

New `src/pages/ServiceOrders/RealDetail/AdminReportSection.tsx`, imported into `src/pages/ServiceOrders/RealDetail/index.tsx` (`RealServiceOrderDetailPage`) and rendered only when `role === 'admin'` — Centro and Orthodontist see nothing here, since nothing persists for them to read yet. Rendered as a second card below the existing "Dados da requisição" card, same visual pattern (`rounded-lg border ... bg-white p-6 ...`), titled "Relatório de Programação".

Two `FileUpload` fields:
- **Relatório do Sumário**
- **Alternativa do Plano de Tratamento**

Plus an "Enviar Relatórios" `Button`, disabled until both files are selected — matching the original (pre-deletion, mocked) design's documented behavior. `AdminReportSection` takes the branch id as a prop (`branchId: string`, sourced from `os.branchId` by the parent, which already has the loaded service order).

**On click:** both files upload to Firebase Storage in parallel — two `useFileUpload()` instances, `Promise.all`, same pattern as Nova's page — at path `service-orders/{branchId}/reports/{uuid}-{filename}` (namespaced under `reports/` to keep them separate from exam files at the same branch). On success: a success toast (`sonner`, matching the codebase's existing toast usage) and both fields reset to `null`. On failure: an inline error message below the button, same pattern as Nova page's `uploadError` state.

**No backend call follows the upload.** This is a deliberate, temporary state — there is nowhere on the real `ServiceOrder` model to persist these URLs yet. The component carries an explicit code comment stating this plainly (uploads are real; persistence is not; this is the two-line change to make once backend report fields ship) so it reads as a known, flagged gap rather than an oversight.

## Non-goals

No backend persistence of report URLs (the reason this is explicitly temporary — tracked in `CLAUDE.md`'s Open Decisions, to be updated once this ships). No read-only report view for Centro/Orto — there's nothing to show them since nothing persists. No multi-file-per-field support anywhere. No file-type/size restrictions beyond today's implicit any-file acceptance (the `accept` prop exists on `FileUpload` for future use but no call site sets it in this plan). No changes to `useFileUpload` itself — it's reused as-is by both consumers.
