# File Upload — Design

## Context

This is Sub-project 3 of the backend integration decomposition ("Firebase Storage direct upload"). The real backend has no file upload endpoint at all — `ServiceOrder`'s three exam-file fields (`upper_arch`, `lower_arch`, `profile_teleradiography`) are just URL strings; the backend doc is explicit that the frontend uploads directly to the Firebase Storage bucket and only sends the resulting URL to Rails ("mesmo padrão de avatar/image no resto do app" — the same pattern used elsewhere in the main app). CLAUDE.md already documents the intended shape: upload to Firebase Storage first via its own `useFileUpload` hook, then send the resulting URL to Rails as a separate mutation — never merged into one, since they fail independently.

Today, the New Service Order form (`src/pages/Centro/ServiceOrders/Nova/index.tsx`) just uses each selected file's raw filename as a placeholder — no upload happens at all. `src/config/firebase.ts` already exports a configured `storage` instance (already wired and tested), so no new Firebase setup is needed — this is purely about the upload hook and its two consumers.

## A. `useFileUpload` hook

New file `src/hooks/useFileUpload.ts`, built on `@tanstack/react-query`'s `useMutation` rather than hand-rolled state — an upload is a one-shot async write with tracked state, exactly what `useMutation` models, and every other mutation in this codebase (`useCreate`, `useSendReportMutation`) already follows this pattern:

```ts
import { useMutation } from '@tanstack/react-query'
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage'
import { storage } from '@/config/firebase'

interface UploadFileInput {
  file: File
  path: string
}

export function useFileUpload() {
  return useMutation({
    mutationFn: async ({ file, path }: UploadFileInput) => {
      const fileRef = ref(storage, path)
      await uploadBytes(fileRef, file)
      return getDownloadURL(fileRef)
    },
  })
}
```

No `toast.success` on individual uploads — three silent successes as part of one submit action would be noisy; the Service Order creation mutation's own toast remains the one user-facing confirmation. Uses `uploadBytes` (simple, promise-based), not the resumable/progress-tracking variant — no per-file progress UI is needed for the "upload on submit" flow this feeds into.

**Storage path convention:** `service-orders/{branchId}/{crypto.randomUUID()}-{file.name}` — groups every exam file by the branch that submitted it (a real folder in the Storage console, since `/` in an object path renders as one), stays collision-proof via the random UUID prefix, and needs no dependency on a Service Order id, which doesn't exist yet at upload time (files must be uploaded *before* the OS is created, since the create payload needs real URLs).

## B. Wiring into the New Service Order form

`Centro/ServiceOrders/Nova/index.tsx` calls `useFileUpload()` three times — one independent instance per field, so all three can upload in parallel without their loading/error state colliding. `onSubmit` becomes async, orchestrating uploads before creation:

```tsx
const upperArchUpload = useFileUpload()
const lowerArchUpload = useFileUpload()
const teleRxUpload = useFileUpload()
const { mutate, isPending: isCreating } = serviceOrderHooks.useCreate()
const [uploadError, setUploadError] = useState(false)

const isSubmitting =
  isCreating || upperArchUpload.isPending || lowerArchUpload.isPending || teleRxUpload.isPending

async function onSubmit(values: NewServiceOrderFormValues) {
  setUploadError(false)

  let upperArchScan: string, lowerArchScan: string, cephalometric: string
  try {
    ;[upperArchScan, lowerArchScan, cephalometric] = await Promise.all([
      upperArchUpload.mutateAsync({
        file: values.upperArchScan[0],
        path: `service-orders/${branchId}/${crypto.randomUUID()}-${values.upperArchScan[0].name}`,
      }),
      lowerArchUpload.mutateAsync({
        file: values.lowerArchScan[0],
        path: `service-orders/${branchId}/${crypto.randomUUID()}-${values.lowerArchScan[0].name}`,
      }),
      teleRxUpload.mutateAsync({
        file: values.cephalometric[0],
        path: `service-orders/${branchId}/${crypto.randomUUID()}-${values.cephalometric[0].name}`,
      }),
    ])
  } catch {
    setUploadError(true)
    return
  }

  mutate(
    {
      number: values.number,
      branchId,
      branchName: branch?.name ?? '',
      documentationCenterName: branch?.documentationCenterName ?? '',
      orthodontistName: values.orthodontistName,
      orthodontistEmail: values.orthodontistEmail,
      dentition: 'permanente',
      planningOpinion: values.planningOpinion,
      files: { upperArchScan, lowerArchScan, cephalometric },
    },
    { onSuccess: () => navigate(`/centro/ordens-de-servico?branchId=${branchId}`) },
  )
}
```

- `isSubmitting` replaces the current `isPending` everywhere the button reads it — the button shows "Enviando..." across the whole upload → create sequence, not just the final create step.
- A failed upload shows one inline message — "Não foi possível enviar os arquivos. Tente novamente." — distinct from the existing "Sem créditos disponíveis" / branch-load-error messages, and does **not** attempt to create the Service Order. The user just clicks "Enviar" again, re-attempting all three uploads (no partial-retry bookkeeping).
- Nothing about validation, the credits check, or the create-mutation's other fields changes.

## C. OS Detail page: files become real links

`os.files.upperArchScan`/`lowerArchScan`/`cephalometric` are now full Firebase Storage URLs instead of plain filenames — `src/pages/ServiceOrders/Detail/index.tsx`'s current plain-text rendering (`📎 {os.files.upperArchScan}`) would otherwise show a long, unreadable URL. It becomes a clickable link, matching the styling already used on the same page for the diagnostic/treatment-plan report links:

```tsx
<a
  href={os.files.upperArchScan}
  target="_blank"
  rel="noreferrer"
  className="text-sky-600 hover:underline dark:text-sky-400"
>
  📎 Ver arquivo
</a>
```

(same treatment for the other two files). A generic "Ver arquivo" label is used rather than trying to extract a display name from the URL — the surrounding field labels ("arco superior," "arco inferior," "telerradiografia") already say what each one is.

## Testing

- **`src/hooks/useFileUpload.test.ts`** (new) — mocks `firebase/storage`'s `ref`/`uploadBytes`/`getDownloadURL` (matching the existing mocking pattern already established in `src/config/firebase.test.ts`): a successful upload calls `uploadBytes` then `getDownloadURL` and resolves with the URL; a rejected `uploadBytes` call surfaces through `isPending`/`error` without calling `getDownloadURL`.
- **`Centro/ServiceOrders/Nova/index.test.tsx`** — extend the existing "creates the service order and returns to the list" test to assert the created record's file fields are the *uploaded URLs* (from the mocked `getDownloadURL`), not the raw filenames. Add one new test: an upload failure shows the inline error message and does not create a Service Order (the mock fixture gains no new entry).
- **`ServiceOrders/Detail/index.test.tsx`** — update the existing file-display assertions to check for `role: 'link'` with the real URL as `href`, instead of the old plain-text filename check.

## Non-goals

No upload progress bar/percentage (matches the "on submit" simplicity). No client-side file-size/type validation beyond what already exists (the required-file Zod checks). No retry-only-the-failed-file logic. No changes to Firebase Storage security rules (assumed already configured to allow authenticated writes — out of frontend scope; flag to the backend/infra side if uploads fail with a permissions error in practice).
