# OS Images Upload Section Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a 3-image upload section ("Imagem 01"/"Imagem 02"/"Imagem 03") to the OS Detail page — Admin and Orthodontist can upload/replace/cancel each image (uploaded to Firebase Storage, not yet persisted to the backend); Centro sees an always-empty read-only version.

**Architecture:** The existing report-slot component (`EditableReportFileSlot`) is generic already — its state machine has no report-specific logic — so it's renamed to `EditableFileSlot` and gains an optional `accept` prop, then reused by a new `ImagesSection` (editable, local-state-only, no backend call) and a new no-props `ReadOnlyImagesSection`, both wired into the existing role branch on `RealDetail/index.tsx` the same way the report section already is.

**Tech Stack:** React, TypeScript, Vitest, @testing-library/react, @tanstack/react-query (`useMutation` via `useFileUpload`/`useFileDelete`), Firebase Storage (mocked in tests via `firebase/storage`).

## Global Constraints

- Labels are exactly "Imagem 01", "Imagem 02", "Imagem 03"; the section heading is "Imagens" (both editable and read-only versions).
- Admin and Orthodontist get the editable section; Centro (`documentation_center`) gets a read-only section that always shows "Aguardando envio" for all three — never conditionally, since no value can ever exist there yet.
- `ImagesSection` must never call `realServiceOrdersByBranchHooks.useUpdate()` or otherwise hit the backend — uploads go to Firebase Storage only, and the resulting URL lives only in local component state.
- Each image slot restricts file selection to images via `accept="image/*"`.
- Spec: `docs/superpowers/specs/2026-08-24-os-images-upload-design.md`

---

### Task 1: Rename `EditableReportFileSlot` → `EditableFileSlot`, add an optional `accept` prop

**Files:**
- Rename: `src/pages/ServiceOrders/RealDetail/EditableReportFileSlot.tsx` → `EditableFileSlot.tsx`
- Rename: `src/pages/ServiceOrders/RealDetail/EditableReportFileSlot.test.tsx` → `EditableFileSlot.test.tsx`
- Modify: `src/pages/ServiceOrders/RealDetail/EditableReportSection.tsx` (import path + JSX tag only)

**Interfaces:**
- Produces: `export default function EditableFileSlot({ label, url, onSend, accept }: EditableFileSlotProps)` where `EditableFileSlotProps = { label: string; url: string | null; onSend: (file: File) => Promise<void>; accept?: string }`. Tasks 2 and 3 import this.

- [ ] **Step 1: Rename the files with git mv (preserves history)**

```bash
git mv src/pages/ServiceOrders/RealDetail/EditableReportFileSlot.tsx src/pages/ServiceOrders/RealDetail/EditableFileSlot.tsx
git mv src/pages/ServiceOrders/RealDetail/EditableReportFileSlot.test.tsx src/pages/ServiceOrders/RealDetail/EditableFileSlot.test.tsx
```

- [ ] **Step 2: Rename the identifiers everywhere they're referenced**

```bash
sed -i '' 's/EditableReportFileSlot/EditableFileSlot/g' src/pages/ServiceOrders/RealDetail/EditableFileSlot.tsx
sed -i '' 's/EditableReportFileSlot/EditableFileSlot/g' src/pages/ServiceOrders/RealDetail/EditableFileSlot.test.tsx
sed -i '' 's/EditableReportFileSlot/EditableFileSlot/g' src/pages/ServiceOrders/RealDetail/EditableReportSection.tsx
```

The third command only touches `EditableReportSection.tsx`'s import statement and its JSX tag (`<EditableReportFileSlot ... />` → `<EditableFileSlot ... />`) — it does not affect `EditableReportSectionProps` or the `EditableReportSection` function name, since those are different strings.

- [ ] **Step 3: Verify no stray references remain anywhere in the repo**

```bash
grep -rn "EditableReportFileSlot" src/
```

Expected: no output.

- [ ] **Step 4: Run the affected tests to confirm the rename alone didn't break anything**

```bash
npx vitest run src/pages/ServiceOrders/RealDetail/EditableFileSlot.test.tsx src/pages/ServiceOrders/RealDetail/EditableReportSection.test.tsx
```

Expected: all tests in both files pass (6 in `EditableFileSlot.test.tsx`, 6 in `EditableReportSection.test.tsx`).

- [ ] **Step 5: Write failing tests for the new `accept` prop**

Append to `src/pages/ServiceOrders/RealDetail/EditableFileSlot.test.tsx`, inside the existing `describe('EditableFileSlot', ...)` block, right after the last existing `it(...)`:

```tsx
  it('forwards the accept prop to the file input when provided', () => {
    render(
      <EditableFileSlot label="Imagem 01" url={null} onSend={vi.fn()} accept="image/*" />,
    )

    expect(screen.getByLabelText('Imagem 01')).toHaveAttribute('accept', 'image/*')
  })

  it('does not set an accept attribute when the prop is omitted', () => {
    render(<EditableFileSlot label="Relatório do Sumário" url={null} onSend={vi.fn()} />)

    expect(screen.getByLabelText('Relatório do Sumário')).not.toHaveAttribute('accept')
  })
```

- [ ] **Step 6: Run the test file to verify the new "forwards" test fails**

```bash
npx vitest run src/pages/ServiceOrders/RealDetail/EditableFileSlot.test.tsx
```

Expected: FAIL — `'forwards the accept prop to the file input when provided'` fails because `EditableFileSlotProps` has no `accept` field yet, so nothing is forwarded to the underlying input. The `'does not set an accept attribute...'` test passes trivially (there's no way to set it yet) — that's expected too, not a problem.

- [ ] **Step 7: Add the `accept` prop and thread it through to `FileUpload`**

In `src/pages/ServiceOrders/RealDetail/EditableFileSlot.tsx`, change:

```tsx
interface EditableFileSlotProps {
  label: string
  url: string | null
  onSend: (file: File) => Promise<void>
}

export default function EditableFileSlot({ label, url, onSend }: EditableFileSlotProps) {
```

to:

```tsx
interface EditableFileSlotProps {
  label: string
  url: string | null
  onSend: (file: File) => Promise<void>
  accept?: string
}

export default function EditableFileSlot({ label, url, onSend, accept }: EditableFileSlotProps) {
```

And change:

```tsx
      <FileUpload label={label} value={file} onChange={setFile} />
```

to:

```tsx
      <FileUpload label={label} value={file} onChange={setFile} accept={accept} />
```

- [ ] **Step 8: Run the test file to verify both new tests pass**

```bash
npx vitest run src/pages/ServiceOrders/RealDetail/EditableFileSlot.test.tsx
```

Expected: PASS — all 8 tests (6 original + 2 new).

- [ ] **Step 9: Run the two affected test files once more and lint**

```bash
npx vitest run src/pages/ServiceOrders/RealDetail/EditableFileSlot.test.tsx src/pages/ServiceOrders/RealDetail/EditableReportSection.test.tsx
npm run lint
```

Expected: both commands exit 0.

- [ ] **Step 10: Commit**

```bash
git add src/pages/ServiceOrders/RealDetail/EditableFileSlot.tsx src/pages/ServiceOrders/RealDetail/EditableFileSlot.test.tsx src/pages/ServiceOrders/RealDetail/EditableReportSection.tsx
git commit -m "refactor: rename EditableReportFileSlot to EditableFileSlot, add accept prop"
```

---

### Task 2: Editable images section — `imageFields.ts` + `ImagesSection.tsx`

**Files:**
- Create: `src/pages/ServiceOrders/RealDetail/imageFields.ts`
- Create: `src/pages/ServiceOrders/RealDetail/ImagesSection.tsx`
- Test: `src/pages/ServiceOrders/RealDetail/ImagesSection.test.tsx`

**Interfaces:**
- Consumes: `EditableFileSlot` from `./EditableFileSlot` (Task 1) — props `{ label, url, onSend, accept }`. `useFileUpload`/`useFileDelete` from `@/hooks/useFileUpload` (existing, unchanged — `useFileUpload().mutateAsync({ file, path }): Promise<string>`, `useFileDelete().mutate(url: string)`).
- Produces: `export type ImageField = 'image1' | 'image2' | 'image3'` and `export const IMAGE_FIELDS: { field: ImageField; label: string }[]` from `imageFields.ts` — Task 3 imports both. `export default function ImagesSection({ os }: { os: RealServiceOrder })` from `ImagesSection.tsx` — Task 4 imports this.

- [ ] **Step 1: Create the field config**

Create `src/pages/ServiceOrders/RealDetail/imageFields.ts`:

```ts
export type ImageField = 'image1' | 'image2' | 'image3'

export const IMAGE_FIELDS: { field: ImageField; label: string }[] = [
  { field: 'image1', label: 'Imagem 01' },
  { field: 'image2', label: 'Imagem 02' },
  { field: 'image3', label: 'Imagem 03' },
]
```

- [ ] **Step 2: Write the failing test file for `ImagesSection`**

Create `src/pages/ServiceOrders/RealDetail/ImagesSection.test.tsx`:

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

  it('uploads an image to Storage and shows it as sent, without calling the backend', async () => {
    const user = userEvent.setup()
    renderSection(makeServiceOrder())

    await user.upload(screen.getByLabelText('Imagem 01'), makeFile('imagem1.jpg'))
    await user.click(screen.getByRole('button', { name: 'Enviar Imagem 01' }))

    const link = await screen.findByRole('link', { name: 'Ver arquivo: Imagem 01' })
    expect(link.getAttribute('href')).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/os-1\/images\/[0-9a-f-]{36}-imagem1\.jpg$/,
    )
    expect(mockedRef).toHaveBeenCalledWith(
      expect.anything(),
      expect.stringMatching(
        /^service-orders\/branch-1\/os-1\/images\/[0-9a-f-]{36}-imagem1\.jpg$/,
      ),
    )
    expect(fetch).not.toHaveBeenCalled()
  })

  it('deletes the previous file after replacing an already-sent image', async () => {
    const user = userEvent.setup()
    renderSection(makeServiceOrder())

    await user.upload(screen.getByLabelText('Imagem 01'), makeFile('imagem1.jpg'))
    await user.click(screen.getByRole('button', { name: 'Enviar Imagem 01' }))
    const firstUrl = (
      await screen.findByRole('link', { name: 'Ver arquivo: Imagem 01' })
    ).getAttribute('href')

    await user.click(screen.getByRole('button', { name: 'Substituir Imagem 01' }))
    await user.upload(screen.getByLabelText('Imagem 01'), makeFile('imagem1-nova.jpg'))
    await user.click(screen.getByRole('button', { name: 'Substituir Imagem 01' }))

    await waitFor(() => expect(mockedDeleteObject).toHaveBeenCalled())
    expect(mockedRef).toHaveBeenCalledWith(expect.anything(), firstUrl)
  })

  it('shows an inline error and keeps the selected file when the upload fails', async () => {
    const user = userEvent.setup()
    mockedUploadBytes.mockRejectedValue(new Error('network error'))
    renderSection(makeServiceOrder())

    await user.upload(screen.getByLabelText('Imagem 02'), makeFile('imagem2.jpg'))
    await user.click(screen.getByRole('button', { name: 'Enviar Imagem 02' }))

    expect(
      await screen.findByText('Não foi possível enviar o arquivo. Tente novamente.'),
    ).toBeInTheDocument()
    expect(screen.getByText('imagem2.jpg')).toBeInTheDocument()
    expect(mockedDeleteObject).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 3: Run the test file to verify it fails**

```bash
npx vitest run src/pages/ServiceOrders/RealDetail/ImagesSection.test.tsx
```

Expected: FAIL — `Cannot find module './ImagesSection'` (the component doesn't exist yet).

- [ ] **Step 4: Implement `ImagesSection.tsx`**

Create `src/pages/ServiceOrders/RealDetail/ImagesSection.tsx`:

```tsx
import { useState } from 'react'
import { useFileDelete, useFileUpload } from '@/hooks/useFileUpload'
import type { RealServiceOrder } from '@/@types'
import { IMAGE_FIELDS, type ImageField } from './imageFields'
import EditableFileSlot from './EditableFileSlot'

interface ImagesSectionProps {
  os: RealServiceOrder
}

export default function ImagesSection({ os }: ImagesSectionProps) {
  const uploadFile = useFileUpload()
  const deleteFile = useFileDelete()
  const [urls, setUrls] = useState<Record<ImageField, string | null>>({
    image1: null,
    image2: null,
    image3: null,
  })

  async function handleSend(field: ImageField, file: File) {
    const oldUrl = urls[field]
    const path = `service-orders/${os.branchId}/${os.id}/images/${crypto.randomUUID()}-${file.name}`
    const newUrl = await uploadFile.mutateAsync({ file, path })

    setUrls((prev) => ({ ...prev, [field]: newUrl }))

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
            url={urls[field]}
            onSend={(file) => handleSend(field, file)}
            accept="image/*"
          />
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 5: Run the test file to verify it passes**

```bash
npx vitest run src/pages/ServiceOrders/RealDetail/ImagesSection.test.tsx
```

Expected: PASS — all 5 tests.

- [ ] **Step 6: Commit**

```bash
git add src/pages/ServiceOrders/RealDetail/imageFields.ts src/pages/ServiceOrders/RealDetail/ImagesSection.tsx src/pages/ServiceOrders/RealDetail/ImagesSection.test.tsx
git commit -m "feat: add editable Images section for OS Detail (Storage upload, no backend persistence yet)"
```

---

### Task 3: Read-only images section — `ReadOnlyImagesSection.tsx`

**Files:**
- Create: `src/pages/ServiceOrders/RealDetail/ReadOnlyImagesSection.tsx`
- Test: `src/pages/ServiceOrders/RealDetail/ReadOnlyImagesSection.test.tsx`

**Interfaces:**
- Consumes: `IMAGE_FIELDS` from `./imageFields` (Task 2).
- Produces: `export default function ReadOnlyImagesSection()` — no props. Task 4 imports this.

- [ ] **Step 1: Write the failing test file**

Create `src/pages/ServiceOrders/RealDetail/ReadOnlyImagesSection.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import ReadOnlyImagesSection from './ReadOnlyImagesSection'

describe('ReadOnlyImagesSection', () => {
  it('shows the heading and a pending message for all three images', () => {
    render(<ReadOnlyImagesSection />)

    expect(screen.getByRole('heading', { name: 'Imagens' })).toBeInTheDocument()
    expect(screen.getByText('Imagem 01')).toBeInTheDocument()
    expect(screen.getByText('Imagem 02')).toBeInTheDocument()
    expect(screen.getByText('Imagem 03')).toBeInTheDocument()
    expect(screen.getAllByText('Aguardando envio')).toHaveLength(3)
  })
})
```

- [ ] **Step 2: Run the test file to verify it fails**

```bash
npx vitest run src/pages/ServiceOrders/RealDetail/ReadOnlyImagesSection.test.tsx
```

Expected: FAIL — `Cannot find module './ReadOnlyImagesSection'`.

- [ ] **Step 3: Implement `ReadOnlyImagesSection.tsx`**

Create `src/pages/ServiceOrders/RealDetail/ReadOnlyImagesSection.tsx`:

```tsx
import { IMAGE_FIELDS } from './imageFields'

export default function ReadOnlyImagesSection() {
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
              <span className="text-gray-500 dark:text-gray-400">Aguardando envio</span>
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

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/pages/ServiceOrders/RealDetail/ReadOnlyImagesSection.tsx src/pages/ServiceOrders/RealDetail/ReadOnlyImagesSection.test.tsx
git commit -m "feat: add read-only Images section for OS Detail (Centro view)"
```

---

### Task 4: Wire the Images section into OS Detail, update tests, update CLAUDE.md

**Files:**
- Modify: `src/pages/ServiceOrders/RealDetail/index.tsx`
- Modify: `src/pages/ServiceOrders/RealDetail/index.test.tsx`
- Modify: `CLAUDE.md`

**Interfaces:**
- Consumes: `ImagesSection` from `./ImagesSection` (Task 2), `ReadOnlyImagesSection` from `./ReadOnlyImagesSection` (Task 3).

- [ ] **Step 1: Write the failing test — extend the three existing role tests in `index.test.tsx`**

In `src/pages/ServiceOrders/RealDetail/index.test.tsx`, replace the admin test:

```tsx
  it('shows the editable report upload section for admin', async () => {
    mockedUseAuth.mockReturnValue({
      user: { uid: 'firebase_admin_1' } as never,
      role: 'admin',
      loading: false,
      signIn: vi.fn(),
      signOut: vi.fn(),
    })
    renderDetail('3')

    expect(
      await screen.findByRole('heading', { name: 'Relatório de Programação' }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Relatório do Sumário')).toBeInTheDocument()
  })
```

with:

```tsx
  it('shows the editable report and images upload sections for admin', async () => {
    mockedUseAuth.mockReturnValue({
      user: { uid: 'firebase_admin_1' } as never,
      role: 'admin',
      loading: false,
      signIn: vi.fn(),
      signOut: vi.fn(),
    })
    renderDetail('3')

    expect(
      await screen.findByRole('heading', { name: 'Relatório de Programação' }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Relatório do Sumário')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Imagens' })).toBeInTheDocument()
    expect(screen.getByLabelText('Imagem 01')).toBeInTheDocument()
  })
```

Replace the documentation_center test:

```tsx
  it('shows the read-only report section instead of the editable upload UI for a documentation_center viewer', async () => {
    renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    expect(
      screen.getByRole('heading', { name: 'Relatório de Programação' }),
    ).toBeInTheDocument()
    expect(screen.getAllByText('Aguardando envio')).toHaveLength(2)
    expect(screen.queryByLabelText('Relatório do Sumário')).not.toBeInTheDocument()
  })
```

with:

```tsx
  it('shows the read-only report and images sections instead of the editable upload UI for a documentation_center viewer', async () => {
    renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    expect(
      screen.getByRole('heading', { name: 'Relatório de Programação' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Imagens' })).toBeInTheDocument()
    expect(screen.getAllByText('Aguardando envio')).toHaveLength(5)
    expect(screen.queryByLabelText('Relatório do Sumário')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Imagem 01')).not.toBeInTheDocument()
  })
```

(5 = 2 report fields + 3 image fields, all pending.)

Replace the orthodontist test:

```tsx
  it('shows the editable report upload section for the orthodontist who owns the order', async () => {
    mockedUseAuth.mockReturnValue({
      user: { uid: 'firebase_123456' } as never,
      role: 'orthodontist',
      loading: false,
      signIn: vi.fn(),
      signOut: vi.fn(),
    })
    renderDetail('3')

    expect(
      await screen.findByRole('heading', { name: 'Relatório de Programação' }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Relatório do Sumário')).toBeInTheDocument()
  })
```

with:

```tsx
  it('shows the editable report and images upload sections for the orthodontist who owns the order', async () => {
    mockedUseAuth.mockReturnValue({
      user: { uid: 'firebase_123456' } as never,
      role: 'orthodontist',
      loading: false,
      signIn: vi.fn(),
      signOut: vi.fn(),
    })
    renderDetail('3')

    expect(
      await screen.findByRole('heading', { name: 'Relatório de Programação' }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Relatório do Sumário')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Imagens' })).toBeInTheDocument()
    expect(screen.getByLabelText('Imagem 01')).toBeInTheDocument()
  })
```

Leave every other test in the file untouched.

- [ ] **Step 2: Run the test file to verify the new assertions fail**

```bash
npx vitest run src/pages/ServiceOrders/RealDetail/index.test.tsx
```

Expected: FAIL — all three amended tests fail because no "Imagens" heading exists yet (the page doesn't render an images section at all). All other tests in the file still pass.

- [ ] **Step 3: Wire the Images section into `index.tsx`**

Add two imports after the existing `ReportSection` import:

```tsx
import EditableReportSection from './EditableReportSection'
import ReportSection from './ReportSection'
```

becomes:

```tsx
import EditableReportSection from './EditableReportSection'
import ReportSection from './ReportSection'
import ImagesSection from './ImagesSection'
import ReadOnlyImagesSection from './ReadOnlyImagesSection'
```

And change the end of the component from:

```tsx
      {role === 'admin' || role === 'orthodontist' ? (
        <EditableReportSection os={os} />
      ) : (
        <ReportSection os={os} />
      )}
    </div>
  )
}
```

to:

```tsx
      {role === 'admin' || role === 'orthodontist' ? (
        <EditableReportSection os={os} />
      ) : (
        <ReportSection os={os} />
      )}

      {role === 'admin' || role === 'orthodontist' ? (
        <ImagesSection os={os} />
      ) : (
        <ReadOnlyImagesSection />
      )}
    </div>
  )
}
```

- [ ] **Step 4: Run the test file to verify it passes**

```bash
npx vitest run src/pages/ServiceOrders/RealDetail/index.test.tsx
```

Expected: PASS — all tests in the file, including the three amended ones.

- [ ] **Step 5: Update `CLAUDE.md` — add the "Imagens" bullet and Open Decision #11**

In `CLAUDE.md`, in the `## Service Order Flow ("Assistente Automático")` section, immediately after the existing "Relatório de Programação" bullet (the paragraph that ends `...or "Aguardando envio" for ones not yet sent.` for the OS Detail section), add a new bullet:

```markdown
- Section "Imagens": on Admin's and the Orthodontist's view (`ImagesSection`, `src/pages/ServiceOrders/RealDetail/ImagesSection.tsx`, composed of `EditableFileSlot`s — the same generic file-slot component `EditableReportSection` uses), each of the three images ("Imagem 01", "Imagem 02", "Imagem 03", `accept="image/*"`) can be sent or replaced independently: a file uploads to Firebase Storage at `service-orders/{branchId}/{serviceOrderId}/images/{uuid}-{filename}`, replacing an already-sent image deletes the old Storage file afterward (best-effort) — but unlike reports, the resulting URL is **not yet persisted anywhere**; it lives only in the page's local component state and is lost on navigation or refresh, since the real `ServiceOrder` has no matching fields yet (see Open Decision #11). Centro sees a read-only `ReadOnlyImagesSection` instead — always rendered, always showing "Aguardando envio" for all three, since a value can never exist here today.
```

In the `## Open Decisions (confirm before implementing)` section, immediately after item 10 (the last item, already resolved), add a new unresolved item 11:

```markdown
11. **Persisting the 3 OS images on the real `ServiceOrder`**: `ImagesSection` (`src/pages/ServiceOrders/RealDetail/ImagesSection.tsx`) uploads each of "Imagem 01"/"Imagem 02"/"Imagem 03" to Firebase Storage on send/replace, deleting the previous file from Storage on replace — but the resulting URL is never persisted; it lives only in the page's local component state and is lost on navigation or refresh. The real `ServiceOrder` model has no matching fields yet. Once it does (3 new nullable URL columns, same shape as `report_url`/`report_summary_url`), `ImagesSection` should persist each upload via the existing generic `PATCH /service_orders/:id`, the same pattern `EditableReportSection` already uses — see Open Decision #9's resolution for the exact shape to follow.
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
git commit -m "feat: wire Images section into OS Detail page for all three roles"
```
