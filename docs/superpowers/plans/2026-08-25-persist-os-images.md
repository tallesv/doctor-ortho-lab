# Persist OS Images to the Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Resolve CLAUDE.md Open Decision #11 — the OS Detail page's 3 images ("Imagem 01"/"Imagem 02"/"Imagem 03") now persist to the real `ServiceOrder` backend (fields `image1`/`image2`/`image3`, no `_url` suffix), instead of living only in local component state.

**Architecture:** `ImagesSection` (editable, admin/orthodontist) is rewritten to mirror `EditableReportSection` exactly — read `os[field]` directly, persist via the existing generic `realServiceOrdersByBranchHooks.useUpdate()`, delete the old Storage file on replace — but with no status side effect (confirmed: images never flip `status`, unlike reports). `ReadOnlyImagesSection` (Centro) is rewritten to mirror `ReportSection` — it now takes `os` and shows real "Ver arquivo" links instead of always being empty.

**Tech Stack:** React, TypeScript, Vitest, @testing-library/react, @tanstack/react-query.

## Global Constraints

- Backend field names are exactly `image1`, `image2`, `image3` (confirmed by Talles) — no `_url` suffix, unlike `reportUrl`/`reportSummaryUrl`.
- Persistence follows the exact same pattern as reports: `realServiceOrdersByBranchHooks.useUpdate()` (generic `PATCH /service_orders/:id`), old Storage file deleted best-effort on replace.
- Uploading an image must NEVER change `status` — confirmed no status side effect (unlike reports, which flip to `answered` once both are set). Images are purely informational.
- The "As imagens enviadas ainda não são salvas permanentemente." hint in `ImagesSection` must be removed — it's no longer true.
- Spec: this plan's own header (no separate spec doc — see conversation design summary).

---

### Task 1: Persist uploads — `RealServiceOrder` type + `ImagesSection.tsx` rewrite

**Files:**
- Modify: `src/@types/RealServiceOrder.ts`
- Modify: `src/pages/ServiceOrders/RealDetail/ImagesSection.tsx`
- Modify: `src/pages/ServiceOrders/RealDetail/ImagesSection.test.tsx` (full rewrite)
- Modify: `src/pages/ServiceOrders/RealDetail/ReportSection.test.tsx` (fixture only, 3-line addition)
- Modify: `src/pages/ServiceOrders/RealDetail/EditableReportSection.test.tsx` (fixture only, 3-line addition)

**Interfaces:**
- Produces: `RealServiceOrder` gains `image1: string | null`, `image2: string | null`, `image3: string | null`. `ImagesSection` keeps its existing `{ os: RealServiceOrder }` props — Task 3's wiring in `index.tsx` is unaffected.

- [ ] **Step 1: Add the 3 image fields to `RealServiceOrder`**

In `src/@types/RealServiceOrder.ts`, change:

```ts
  reportUrl: string | null // Alternativa do Plano de Tratamento
  reportSummaryUrl: string | null // Relatório do Sumário
  createdAt: string
  updatedAt: string
```

to:

```ts
  reportUrl: string | null // Alternativa do Plano de Tratamento
  reportSummaryUrl: string | null // Relatório do Sumário
  image1: string | null
  image2: string | null
  image3: string | null
  createdAt: string
  updatedAt: string
```

- [ ] **Step 1b: Fix the two other test fixtures this type change breaks**

`ReportSection.test.tsx` and `EditableReportSection.test.tsx` each build a full, typed `RealServiceOrder` object literal in a local `makeServiceOrder()` helper — the 3 new required fields must be added to both, or `tsc` fails on both files even though neither's actual test logic changes.

In `src/pages/ServiceOrders/RealDetail/ReportSection.test.tsx`, change:

```ts
    reportUrl: null,
    reportSummaryUrl: null,
    createdAt: '2026-08-08T10:00:00.000Z',
```

to:

```ts
    reportUrl: null,
    reportSummaryUrl: null,
    image1: null,
    image2: null,
    image3: null,
    createdAt: '2026-08-08T10:00:00.000Z',
```

Make the exact same change (same before/after text) in `src/pages/ServiceOrders/RealDetail/EditableReportSection.test.tsx`.

- [ ] **Step 2: Rewrite `ImagesSection.test.tsx` (this is the new expected behavior — write it before touching the component)**

Replace the entire contents of `src/pages/ServiceOrders/RealDetail/ImagesSection.test.tsx` with:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage'
import ImagesSection from './ImagesSection'
import type { RealServiceOrder } from '@/@types'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null }, storage: {} }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('firebase/storage', () => ({
  ref: vi.fn(),
  uploadBytes: vi.fn(),
  getDownloadURL: vi.fn(),
  deleteObject: vi.fn(),
}))

const mockedRef = vi.mocked(ref)
const mockedUploadBytes = vi.mocked(uploadBytes)
const mockedGetDownloadURL = vi.mocked(getDownloadURL)
const mockedDeleteObject = vi.mocked(deleteObject)

function makeFile(name: string) {
  return new File(['conteudo'], name, { type: 'image/jpeg' })
}

function jsonResponse(body: object, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function makeServiceOrder(overrides: Partial<RealServiceOrder> = {}): RealServiceOrder {
  return {
    id: 'os-1',
    branchId: 'branch-1',
    orthodontistId: 'orth-1',
    orderNumber: 'OS-2026-001',
    status: 'sent',
    requestDate: '2026-08-08',
    responseDate: null,
    patientName: 'Maria Silva',
    age: 14,
    dentition: 'mixed',
    opinion: 'ortho_surgical',
    upperArch: null,
    lowerArch: null,
    profileTeleradiography: null,
    reportUrl: null,
    reportSummaryUrl: null,
    image1: null,
    image2: null,
    image3: null,
    createdAt: '2026-08-08T10:00:00.000Z',
    updatedAt: '2026-08-08T10:00:00.000Z',
    branch: { id: 'branch-1', documentationCenterId: 'dc-1', name: 'Filial Paulista' },
    orthodontist: {
      id: 'orth-1',
      name: 'Dr. Exemplo',
      email: 'exemplo@clinicabr.com',
      phoneNumber: '(11) 99999-9999',
      specialty: 'Ortodontia',
      firebaseId: 'firebase_123456',
    },
    ...overrides,
  }
}

function renderSection(os: RealServiceOrder) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <ImagesSection os={os} />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  mockedRef.mockReset()
  mockedUploadBytes.mockReset()
  mockedGetDownloadURL.mockReset()
  mockedDeleteObject.mockReset()
  mockedRef.mockImplementation((_storage, path) => ({ fullPath: path }) as never)
  mockedUploadBytes.mockResolvedValue({} as never)
  mockedGetDownloadURL.mockImplementation(
    async (fileRef) => `https://storage.test/${(fileRef as { fullPath: string }).fullPath}`,
  )
  mockedDeleteObject.mockResolvedValue(undefined as never)
  vi.stubGlobal('fetch', vi.fn())
  vi.mocked(fetch).mockResolvedValue(jsonResponse({ id: 'os-1' }))
})

describe('ImagesSection', () => {
  it('renders the section heading and all three image slots', () => {
    renderSection(makeServiceOrder())

    expect(screen.getByRole('heading', { name: 'Imagens' })).toBeInTheDocument()
    expect(screen.getByLabelText('Imagem 01')).toBeInTheDocument()
    expect(screen.getByLabelText('Imagem 02')).toBeInTheDocument()
    expect(screen.getByLabelText('Imagem 03')).toBeInTheDocument()
  })

  it('restricts each slot to image files', () => {
    renderSection(makeServiceOrder())

    expect(screen.getByLabelText('Imagem 01')).toHaveAttribute('accept', 'image/*')
    expect(screen.getByLabelText('Imagem 02')).toHaveAttribute('accept', 'image/*')
    expect(screen.getByLabelText('Imagem 03')).toHaveAttribute('accept', 'image/*')
  })

  it('uploads and persists a single image, never touching status', async () => {
    const user = userEvent.setup()
    renderSection(makeServiceOrder())

    await user.upload(screen.getByLabelText('Imagem 01'), makeFile('imagem1.jpg'))
    await user.click(screen.getByRole('button', { name: 'Enviar Imagem 01' }))

    await waitFor(() => expect(fetch).toHaveBeenCalled())
    expect(fetch).toHaveBeenCalledTimes(1)

    expect(mockedRef).toHaveBeenCalledWith(
      expect.anything(),
      expect.stringMatching(
        /^service-orders\/branch-1\/os-1\/images\/[0-9a-f-]{36}-imagem1\.jpg$/,
      ),
    )

    const patchCall = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === 'PATCH')
    const body = JSON.parse(patchCall![1]!.body as string)
    expect(patchCall?.[0]).toContain('/service_orders/os-1')
    expect(body.service_order.image1).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/os-1\/images\/[0-9a-f-]{36}-imagem1\.jpg$/,
    )
    expect(body.service_order.status).toBeUndefined()
    expect(mockedDeleteObject).not.toHaveBeenCalled()
  })

  it('deletes the previous file after replacing an already-sent image', async () => {
    const user = userEvent.setup()
    const oldUrl = 'https://storage.test/service-orders/branch-1/os-1/images/OLD-imagem1.jpg'
    renderSection(makeServiceOrder({ image1: oldUrl }))

    await user.click(screen.getByRole('button', { name: 'Substituir Imagem 01' }))
    await user.upload(screen.getByLabelText('Imagem 01'), makeFile('novo-imagem1.jpg'))
    await user.click(screen.getByRole('button', { name: 'Substituir Imagem 01' }))

    await waitFor(() => expect(fetch).toHaveBeenCalled())
    await waitFor(() => expect(mockedDeleteObject).toHaveBeenCalled())

    expect(mockedRef).toHaveBeenCalledWith(expect.anything(), oldUrl)
  })

  it('does not surface an error when deleting the old file after a successful replace fails', async () => {
    const user = userEvent.setup()
    const oldUrl = 'https://storage.test/service-orders/branch-1/os-1/images/OLD-imagem1.jpg'
    mockedDeleteObject.mockRejectedValue(new Error('not-found'))
    renderSection(makeServiceOrder({ image1: oldUrl }))

    await user.click(screen.getByRole('button', { name: 'Substituir Imagem 01' }))
    await user.upload(screen.getByLabelText('Imagem 01'), makeFile('novo-imagem1.jpg'))
    await user.click(screen.getByRole('button', { name: 'Substituir Imagem 01' }))

    await waitFor(() => expect(fetch).toHaveBeenCalled())
    await waitFor(() => expect(mockedDeleteObject).toHaveBeenCalled())

    expect(
      screen.queryByText('Não foi possível enviar o arquivo. Tente novamente.'),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver arquivo: Imagem 01' })).toBeInTheDocument()
  })

  it('keeps the selected file and does not delete anything when persisting fails', async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ error: 'server error' }, 500))
    renderSection(makeServiceOrder())

    await user.upload(screen.getByLabelText('Imagem 01'), makeFile('imagem1.jpg'))
    await user.click(screen.getByRole('button', { name: 'Enviar Imagem 01' }))

    expect(
      await screen.findByText('Não foi possível enviar o arquivo. Tente novamente.'),
    ).toBeInTheDocument()
    expect(screen.getByText('imagem1.jpg')).toBeInTheDocument()
    expect(mockedDeleteObject).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 3: Run the test file to verify it fails**

```bash
npx vitest run src/pages/ServiceOrders/RealDetail/ImagesSection.test.tsx
```

Expected: FAIL. The current `ImagesSection` never calls `fetch`/the backend, so the persistence-related tests (`uploads and persists...`, `deletes the previous file after replacing...`, `does not surface an error...`) fail. The "renders heading/slots" and "restricts to image files" tests still pass — that's expected, not a problem.

- [ ] **Step 4: Rewrite `ImagesSection.tsx` to persist via the backend**

Replace the entire contents of `src/pages/ServiceOrders/RealDetail/ImagesSection.tsx` with:

```tsx
import { useFileDelete, useFileUpload } from '@/hooks/useFileUpload'
import { realServiceOrdersByBranchHooks } from '@/shared/api/RealServiceOrders'
import type { RealServiceOrder } from '@/@types'
import { IMAGE_FIELDS, type ImageField } from './imageFields'
import EditableFileSlot from './EditableFileSlot'

interface ImagesSectionProps {
  os: RealServiceOrder
}

export default function ImagesSection({ os }: ImagesSectionProps) {
  const uploadFile = useFileUpload()
  const deleteFile = useFileDelete()
  const updateServiceOrder = realServiceOrdersByBranchHooks.useUpdate()

  async function handleSend(field: ImageField, file: File) {
    const oldUrl = os[field]
    const path = `service-orders/${os.branchId}/${os.id}/images/${crypto.randomUUID()}-${file.name}`
    const newUrl = await uploadFile.mutateAsync({ file, path })

    const input: Partial<RealServiceOrder> = {}
    input[field] = newUrl

    await updateServiceOrder.mutateAsync({ id: os.id, input })

    if (oldUrl) {
      deleteFile.mutate(oldUrl)
    }
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Imagens</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {IMAGE_FIELDS.map(({ field, label }) => (
          <EditableFileSlot
            key={field}
            label={label}
            url={os[field]}
            onSend={(file) => handleSend(field, file)}
            accept="image/*"
          />
        ))}
      </div>
    </div>
  )
}
```

Note this drops the local `useState` url map entirely (reads `os[field]` directly, same as `EditableReportSection`), drops the "As imagens enviadas ainda não são salvas permanentemente." hint paragraph, and never touches `status`.

- [ ] **Step 5: Run the test file to verify it passes**

```bash
npx vitest run src/pages/ServiceOrders/RealDetail/ImagesSection.test.tsx
```

Expected: PASS — all 6 tests.

- [ ] **Step 6: Run `tsc` and the affected test files, confirm no regressions**

```bash
npx tsc -b
npx vitest run src/pages/ServiceOrders/RealDetail/ImagesSection.test.tsx src/pages/ServiceOrders/RealDetail/EditableReportSection.test.tsx src/pages/ServiceOrders/RealDetail/ReportSection.test.tsx
```

Expected: `tsc` exits 0 — this is the real check that Step 1b's fixture fixes were both correct and complete, since `EditableReportSection.test.tsx` and `ReportSection.test.tsx` would otherwise fail to compile (missing the 3 new required fields). It also confirms `src/pages/ServiceOrders/RealDetail/ReadOnlyImagesSection.tsx` — untouched until Task 2 — still compiles against the new `RealServiceOrder` type, since it takes no `os` prop yet. All three test files pass.

- [ ] **Step 7: Commit**

```bash
git add src/@types/RealServiceOrder.ts src/pages/ServiceOrders/RealDetail/ImagesSection.tsx src/pages/ServiceOrders/RealDetail/ImagesSection.test.tsx src/pages/ServiceOrders/RealDetail/ReportSection.test.tsx src/pages/ServiceOrders/RealDetail/EditableReportSection.test.tsx
git commit -m "feat: persist OS image uploads to the backend (image1/image2/image3)"
```

---

### Task 2: Read-only view — `ReadOnlyImagesSection.tsx` rewrite

**Files:**
- Modify: `src/pages/ServiceOrders/RealDetail/ReadOnlyImagesSection.tsx`
- Modify: `src/pages/ServiceOrders/RealDetail/ReadOnlyImagesSection.test.tsx` (full rewrite)

**Interfaces:**
- Consumes: `RealServiceOrder` (Task 1's `image1`/`image2`/`image3` fields), `IMAGE_FIELDS` from `./imageFields` (unchanged).
- Produces: `export default function ReadOnlyImagesSection({ os }: { os: RealServiceOrder })` — Task 3's wiring in `index.tsx` passes `os` here.

- [ ] **Step 1: Rewrite the test file for the new `os`-driven behavior**

Replace the entire contents of `src/pages/ServiceOrders/RealDetail/ReadOnlyImagesSection.test.tsx` with:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import ReadOnlyImagesSection from './ReadOnlyImagesSection'
import type { RealServiceOrder } from '@/@types'

function makeServiceOrder(overrides: Partial<RealServiceOrder> = {}): RealServiceOrder {
  return {
    id: 'os-1',
    branchId: 'branch-1',
    orthodontistId: 'orth-1',
    orderNumber: 'OS-2026-001',
    status: 'sent',
    requestDate: '2026-08-08',
    responseDate: null,
    patientName: 'Maria Silva',
    age: 14,
    dentition: 'mixed',
    opinion: 'ortho_surgical',
    upperArch: null,
    lowerArch: null,
    profileTeleradiography: null,
    reportUrl: null,
    reportSummaryUrl: null,
    image1: null,
    image2: null,
    image3: null,
    createdAt: '2026-08-08T10:00:00.000Z',
    updatedAt: '2026-08-08T10:00:00.000Z',
    branch: { id: 'branch-1', documentationCenterId: 'dc-1', name: 'Filial Paulista' },
    orthodontist: {
      id: 'orth-1',
      name: 'Dr. Exemplo',
      email: 'exemplo@clinicabr.com',
      phoneNumber: '(11) 99999-9999',
      specialty: 'Ortodontia',
      firebaseId: 'firebase_123456',
    },
    ...overrides,
  }
}

describe('ReadOnlyImagesSection', () => {
  it('shows a pending message for each image that has not been sent', () => {
    render(<ReadOnlyImagesSection os={makeServiceOrder()} />)

    expect(screen.getByRole('heading', { name: 'Imagens' })).toBeInTheDocument()
    expect(screen.getAllByText('Aguardando envio')).toHaveLength(3)
  })

  it('shows a link for each image that has been sent', () => {
    render(
      <ReadOnlyImagesSection
        os={makeServiceOrder({
          image1: 'https://storage.test/imagem1.jpg',
          image2: 'https://storage.test/imagem2.jpg',
          image3: 'https://storage.test/imagem3.jpg',
        })}
      />,
    )

    expect(screen.getByRole('link', { name: 'Ver arquivo: Imagem 01' })).toHaveAttribute(
      'href',
      'https://storage.test/imagem1.jpg',
    )
    expect(screen.getByRole('link', { name: 'Ver arquivo: Imagem 02' })).toHaveAttribute(
      'href',
      'https://storage.test/imagem2.jpg',
    )
    expect(screen.getByRole('link', { name: 'Ver arquivo: Imagem 03' })).toHaveAttribute(
      'href',
      'https://storage.test/imagem3.jpg',
    )
    expect(screen.queryByText('Aguardando envio')).not.toBeInTheDocument()
  })

  it('shows a link for only the images that have been sent, and a pending message for the others', () => {
    render(
      <ReadOnlyImagesSection
        os={makeServiceOrder({ image2: 'https://storage.test/imagem2.jpg' })}
      />,
    )

    expect(screen.getByRole('link', { name: 'Ver arquivo: Imagem 02' })).toHaveAttribute(
      'href',
      'https://storage.test/imagem2.jpg',
    )
    expect(screen.getAllByText('Aguardando envio')).toHaveLength(2)
  })
})
```

- [ ] **Step 2: Run the test file to verify it fails**

```bash
npx vitest run src/pages/ServiceOrders/RealDetail/ReadOnlyImagesSection.test.tsx
```

Expected: FAIL — TypeScript/render error, since `ReadOnlyImagesSection` currently takes no props and the test now passes `os={...}`.

- [ ] **Step 3: Rewrite `ReadOnlyImagesSection.tsx` to render from `os`**

Replace the entire contents of `src/pages/ServiceOrders/RealDetail/ReadOnlyImagesSection.tsx` with:

```tsx
import type { RealServiceOrder } from '@/@types'
import { IMAGE_FIELDS } from './imageFields'

interface ReadOnlyImagesSectionProps {
  os: RealServiceOrder
}

export default function ReadOnlyImagesSection({ os }: ReadOnlyImagesSectionProps) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Imagens</h2>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2">
        {IMAGE_FIELDS.map(({ field, label }) => (
          <div key={field}>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              {label}
            </dt>
            <dd className="mt-1 text-sm">
              {os[field] ? (
                <a
                  href={os[field]!}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Ver arquivo: ${label}`}
                  className="text-sky-600 hover:underline dark:text-sky-400"
                >
                  Ver arquivo
                </a>
              ) : (
                <span className="text-gray-500 dark:text-gray-400">Aguardando envio</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
```

- [ ] **Step 4: Run the test file to verify it passes**

```bash
npx vitest run src/pages/ServiceOrders/RealDetail/ReadOnlyImagesSection.test.tsx
```

Expected: PASS — all 3 tests.

- [ ] **Step 5: Commit**

```bash
git add src/pages/ServiceOrders/RealDetail/ReadOnlyImagesSection.tsx src/pages/ServiceOrders/RealDetail/ReadOnlyImagesSection.test.tsx
git commit -m "feat: show persisted images in the read-only Images section (Centro view)"
```

---

### Task 3: Wire `os` into `index.tsx`, update fixtures, resolve Open Decision #11

**Files:**
- Modify: `src/pages/ServiceOrders/RealDetail/index.tsx`
- Modify: `src/pages/ServiceOrders/RealDetail/index.test.tsx`
- Modify: `CLAUDE.md`

**Interfaces:**
- Consumes: `ReadOnlyImagesSection` now requires `os` (Task 2).

- [ ] **Step 1: Wire `os` into `index.tsx`**

In `src/pages/ServiceOrders/RealDetail/index.tsx`, change:

```tsx
      {role === 'admin' || role === 'orthodontist' ? (
        <ImagesSection os={os} />
      ) : (
        <ReadOnlyImagesSection />
      )}
```

to:

```tsx
      {role === 'admin' || role === 'orthodontist' ? (
        <ImagesSection os={os} />
      ) : (
        <ReadOnlyImagesSection os={os} />
      )}
```

- [ ] **Step 2: Run `tsc` to verify this was the only call site needing the new prop**

```bash
npx tsc -b
```

Expected: exits 0. (This step is verification, not TDD — `ReadOnlyImagesSection` requiring `os` is already covered by Task 2's tests; this just confirms the one production call site is updated.)

- [ ] **Step 3: Complete the `index.test.tsx` fixture with the 3 new fields**

In `src/pages/ServiceOrders/RealDetail/index.test.tsx`, change:

```ts
  report_url: null,
  report_summary_url: null,
  created_at: '2026-08-08T10:00:00.000Z',
```

to:

```ts
  report_url: null,
  report_summary_url: null,
  image1: null,
  image2: null,
  image3: null,
  created_at: '2026-08-08T10:00:00.000Z',
```

- [ ] **Step 4: Run the full `index.test.tsx` file, confirm it still passes unchanged**

```bash
npx vitest run src/pages/ServiceOrders/RealDetail/index.test.tsx
```

Expected: PASS — all 12 tests, with no assertion changes needed (the `documentation_center` test still expects 5 "Aguardando envio": 2 report fields + 3 image fields, all still null in this fixture; the admin/orthodontist tests still find the `Imagem 01` input since `image1` is null).

- [ ] **Step 5: Update `CLAUDE.md` — resolve Open Decision #11 and update the "Imagens" bullet**

In `CLAUDE.md`, find the "Imagens" bullet in the `## Service Order Flow ("Assistente Automático")` section (currently describing images as "not yet persisted anywhere"). Replace it with:

```markdown
- Section "Imagens": on Admin's and the Orthodontist's view (`ImagesSection`, `src/pages/ServiceOrders/RealDetail/ImagesSection.tsx`, composed of `EditableFileSlot`s — the same generic file-slot component `EditableReportSection` uses), each of the three images ("Imagem 01" = `image1`, "Imagem 02" = `image2`, "Imagem 03" = `image3`, `accept="image/*"`) can be sent or replaced independently: a file uploads to Firebase Storage at `service-orders/{branchId}/{serviceOrderId}/images/{uuid}-{filename}`, then its URL is persisted onto the service order via `PATCH /service_orders/:id`; replacing an already-sent image deletes the old Storage file afterward (best-effort) — same pattern as reports, but uploading an image never changes `status`. Centro sees a read-only `ReadOnlyImagesSection` instead — always rendered, showing a "Ver arquivo" link per sent image or "Aguardando envio" for ones not yet sent.
```

Then find Open Decision #11 in the `## Open Decisions (confirm before implementing)` section (currently titled "Persisting the 3 OS images on the real `ServiceOrder`", unresolved). Replace its full text with:

```markdown
11. ~~Persisting the 3 OS images on the real `ServiceOrder`~~: Resolved 2026-08-25. The real `ServiceOrder` model now has `image1`/`image2`/`image3` fields (no `_url` suffix, unlike the report fields). `ImagesSection` persists each upload's URL via the existing generic `PATCH /service_orders/:id`, deletes the previous file from Storage on replace, and — unlike reports — never changes `status`; that stays governed entirely by the report section. Every role can now view sent images (`ReadOnlyImagesSection` for Centro, `ImagesSection` itself for Admin and the Orthodontist) — see the Service Order Flow section above. Note: any image uploaded before this resolution landed is a permanent, unreachable Storage orphan (per the note appended to this item earlier) — this fix does not retroactively recover those.
```

- [ ] **Step 6: Run the full test suite and lint to check for regressions**

```bash
npm test
npm run lint
```

Expected: both commands exit 0.

- [ ] **Step 7: Commit**

```bash
git add src/pages/ServiceOrders/RealDetail/index.tsx src/pages/ServiceOrders/RealDetail/index.test.tsx CLAUDE.md
git commit -m "feat: wire persisted Images section for Centro and resolve Open Decision #11"
```
