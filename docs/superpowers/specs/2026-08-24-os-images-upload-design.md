# OS Detail: Images Upload Section

## Problem

The OS Detail page (`src/pages/ServiceOrders/RealDetail/`) needs a new section for 3 images ("Imagem 01", "Imagem 02", "Imagem 03"), distinct from the 3 existing exam files (Arco superior, Arco inferior, Telerradiografia) already shown as links on this page. There is no backend support for these images yet — `RealServiceOrder` has no fields for them — but the UI should be built now, uploading directly to Firebase Storage, ready to wire up to backend persistence once it exists.

## Goals

- Let Admin and Orthodontist upload, replace, and cancel-a-replace for each of 3 image slots on their own service orders, reusing the existing upload/replace/cancel interaction already built for reports.
- Restrict the file picker to image files (`accept="image/*"`) for these 3 slots.
- Let Centro (documentation_center) see an always-empty read-only version of the section (no backend field exists yet, so there is nothing to ever populate it with).
- Files genuinely upload to Firebase Storage (so the storage plumbing is real and ready), but the resulting URL is never persisted anywhere — it lives only in the page's local component state and is lost on navigation/refresh.

## Non-goals

- Backend persistence of the 3 image URLs — no `RealServiceOrder` fields exist for them yet. This is a tracked follow-up (a new CLAUDE.md Open Decision), the same shape as the report fields' own history (Open Decision #9, resolved 2026-08-21).
- Any change to the existing 3 exam files (`upperArch`, `lowerArch`, `profileTeleradiography`) — those stay exactly as they are, submitted once at OS creation by Centro, shown as read-only links to every role.
- Any status transition or other side effect from uploading an image — unlike the report section, uploading an image never changes `os.status`.

## Design

### 1. Rename `EditableReportFileSlot` → `EditableFileSlot`, add an optional `accept` prop

`src/pages/ServiceOrders/RealDetail/EditableReportFileSlot.tsx` → `EditableFileSlot.tsx`. Its upload/replace/cancel state machine (selected file, replacing flag, sending/error state) has no report-specific logic — the only report-specific thing about it was its name. It becomes the shared leaf component for both the report section and the new images section.

New prop, threaded through to the existing `FileUpload` component (which already accepts `accept?: string`):

```ts
interface EditableFileSlotProps {
  label: string
  url: string | null
  onSend: (file: File) => Promise<void>
  accept?: string
}
```

`EditableReportSection.tsx` updates its import and usage to the renamed component; report slots don't pass `accept`, so their behavior is unchanged (any file type, as today).

### 2. Field config: `imageFields.ts`

New file, mirroring the existing `reportFields.ts`:

```ts
export const IMAGE_FIELDS: { field: 'image1' | 'image2' | 'image3'; label: string }[] = [
  { field: 'image1', label: 'Imagem 01' },
  { field: 'image2', label: 'Imagem 02' },
  { field: 'image3', label: 'Imagem 03' },
]
```

This `field` type is local to the images feature — it is intentionally not added to `RealServiceOrder`, since the backend has no matching columns.

### 3. Editable section: `ImagesSection.tsx`

Props: `{ os: RealServiceOrder }` (needs `os.branchId`/`os.id` for the Storage path, same as `EditableReportSection`). Holds local state for the 3 URLs, all starting `null`:

```ts
const [urls, setUrls] = useState<Record<ImageField, string | null>>({
  image1: null,
  image2: null,
  image3: null,
})
```

`handleSend(field, file)`, parameterized the same way as `EditableReportSection.handleSend`, but with no update-service-order call and no status side effect:

```ts
async function handleSend(field: ImageField, file: File) {
  const oldUrl = urls[field]
  const path = `service-orders/${os.branchId}/${os.id}/images/${crypto.randomUUID()}-${file.name}`
  const newUrl = await uploadFile.mutateAsync({ file, path })

  setUrls((prev) => ({ ...prev, [field]: newUrl }))

  if (oldUrl) {
    deleteFile.mutate(oldUrl)
  }
}
```

Renders a heading "Imagens" plus a grid of `EditableFileSlot`s (same card layout as `EditableReportSection`), one per `IMAGE_FIELDS` entry, each passed `accept="image/*"`.

### 4. Read-only section: `ReadOnlyImagesSection.tsx`

No props — there is no data source to read from yet. Renders the same heading/layout as `ReportSection`'s per-field rows, but every field is hardcoded to the empty state ("Aguardando envio"), since a value can never exist here today.

### 5. Wiring: `RealDetail/index.tsx`

Immediately after the existing report-section branch:

```tsx
{role === 'admin' || role === 'orthodontist' ? (
  <ImagesSection os={os} />
) : (
  <ReadOnlyImagesSection />
)}
```

### 6. CLAUDE.md: new Open Decision #11, and a Service Order Flow bullet

The Open Decisions section (`CLAUDE.md:173-183`) currently ends at #10, resolved. Add a new, un-resolved **#11**, following the exact shape and level of detail of the former #9 entry (reports, resolved 2026-08-21):

> 11. **Persisting the 3 OS images on the real `ServiceOrder`**: `ImagesSection` (`src/pages/ServiceOrders/RealDetail/ImagesSection.tsx`) uploads each of "Imagem 01"/"Imagem 02"/"Imagem 03" to Firebase Storage on send/replace, deleting the previous file from Storage on replace — but the resulting URL is never persisted; it lives only in the page's local component state and is lost on navigation or refresh. The real `ServiceOrder` model has no matching fields yet. Once it does (3 new nullable URL columns, same shape as `report_url`/`report_summary_url`), `ImagesSection` should persist each upload via the existing generic `PATCH /service_orders/:id`, the same pattern `EditableReportSection` already uses — see Open Decision #9's resolution for the exact shape to follow.

Also add a new bullet in the `## Service Order Flow` section, immediately after the existing "Relatório de Programação" bullet (`CLAUDE.md:171`), inside the "OS Detail" bullet (`CLAUDE.md:168`), describing the new "Imagens" section: who can upload (Admin, Orthodontist), that Centro sees a permanently-empty read-only version, and that uploads reach Firebase Storage but are not yet persisted (cross-referencing Open Decision #11).

## Testing

- `EditableFileSlot`: existing `EditableReportFileSlot` tests continue to pass under the new name; add one case confirming the `accept` prop is forwarded to the underlying file input when provided, and that it's absent when not.
- `ImagesSection`: uploads and replaces persist to local state only (no `fetch`/PATCH call is ever made); replacing an existing image deletes the old Storage file; a failed upload keeps the selected file and doesn't touch state, mirroring `EditableReportSection`'s equivalent tests.
- `ReadOnlyImagesSection`: renders the heading and all 3 labels with "Aguardando envio", no props needed.
- `RealDetail/index.test.tsx`: extend the existing role-visibility tests — admin and orthodontist should see the "Imagens" heading with editable (labeled input) slots; documentation_center should see the "Imagens" heading with all 3 "Aguardando envio" and no inputs.
