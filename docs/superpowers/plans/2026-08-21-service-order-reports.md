# Service Order Reports: Persistence & Viewing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persist the two report files (`report_summary_url`, `report_url`) admins upload onto the real `ServiceOrder`, let Admin send/replace each independently with old-file cleanup, transition status to `answered` once both exist, and let every role view whichever reports have been sent.

**Architecture:** Two new presentational/orchestration components replace the current upload-only `AdminReportSection`: a read-only `ReportSection` (Centro/Orthodontist) and a refactored `AdminReportSection` built from a new reusable `AdminReportFileSlot` (one per report, each independently sendable/replaceable). Persistence reuses the existing generic `realServiceOrdersByBranchHooks.useUpdate()` — no new endpoint. A new `useFileDelete` hook (paired with the existing `useFileUpload`) removes the old Storage file after a replace.

**Tech Stack:** React 19, TypeScript (strict), TanStack Query, Firebase Storage (`firebase/storage`), Vitest + Testing Library, Tailwind.

## Global Constraints

- Persistence is `PATCH /service_orders/:id` via the existing `realServiceOrdersByBranchHooks.useUpdate()` — no new endpoint, no bespoke fetch call.
- Field mapping (confirmed): `reportSummaryUrl` = "Relatório do Sumário"; `reportUrl` = "Alternativa do Plano de Tratamento".
- Sending/replacing each report is independent — never a combined two-file submit.
- Status flips to `answered` only once *both* report fields are present after the current send; replacing an already-answered order's report does not re-trigger or unset it.
- The old Storage file is deleted only after the new URL is durably persisted (upload succeeds, then the `PATCH` succeeds) — deletion is best-effort/fire-and-forget, its failure must never surface as a user-facing error.
- Centro and Orthodontist see the report section always, not gated on any report existing yet ("Aguardando envio" for unset ones).
- No `unknown` type in new code — every new type is explicit.
- Exact Portuguese copy to reuse: "Relatório de Programação", "Relatório do Sumário", "Alternativa do Plano de Tratamento", "Ver arquivo", "Aguardando envio", "Enviar", "Substituir", "Cancelar".
- Full spec: `docs/superpowers/specs/2026-08-21-service-order-reports-design.md`.

---

### Task 1: Type fields and shared report config

**Files:**
- Modify: `src/@types/RealServiceOrder.ts`
- Create: `src/pages/ServiceOrders/RealDetail/reportFields.ts`

**Interfaces:**
- Produces: `RealServiceOrder.reportUrl: string | null`, `RealServiceOrder.reportSummaryUrl: string | null`; `REPORT_FIELDS: { field: 'reportSummaryUrl' | 'reportUrl'; label: string }[]` exported from `reportFields.ts`, ordered `[reportSummaryUrl, reportUrl]`.

This task is a pure type/config addition with no new runtime behavior of its own — verified by typecheck, not a test file.

- [ ] **Step 1: Add the two fields to `RealServiceOrder`**

In `src/@types/RealServiceOrder.ts`, add after `profileTeleradiography: string | null`:

```ts
  reportUrl: string | null // Alternativa do Plano de Tratamento
  reportSummaryUrl: string | null // Relatório do Sumário
```

- [ ] **Step 2: Create the shared field/label config**

Create `src/pages/ServiceOrders/RealDetail/reportFields.ts`:

```ts
export const REPORT_FIELDS: { field: 'reportSummaryUrl' | 'reportUrl'; label: string }[] = [
  { field: 'reportSummaryUrl', label: 'Relatório do Sumário' },
  { field: 'reportUrl', label: 'Alternativa do Plano de Tratamento' },
]
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc -p tsconfig.app.json`
Expected: no errors (nothing consumes the new fields yet; no existing code constructs a `RealServiceOrder` object literal that would need them).

- [ ] **Step 4: Commit**

```bash
git add src/@types/RealServiceOrder.ts src/pages/ServiceOrders/RealDetail/reportFields.ts
git commit -m "feat: add report fields to RealServiceOrder and shared report config"
```

---

### Task 2: `useFileDelete` hook

**Files:**
- Modify: `src/hooks/useFileUpload.ts`
- Test: `src/hooks/useFileUpload.test.tsx`

**Interfaces:**
- Consumes: `storage` from `@/config/firebase`; `ref`, `deleteObject` from `firebase/storage`.
- Produces: `useFileDelete(): UseMutationResult<void, Error, string>` — `mutateAsync(url: string)` resolves once the file at that download URL is deleted.

- [ ] **Step 1: Write the failing tests**

In `src/hooks/useFileUpload.test.tsx`, update the `firebase/storage` mock to add `deleteObject`, import `useFileDelete`, and add a new `describe` block:

```tsx
import { ref, uploadBytes, getDownloadURL, deleteObject, type UploadResult } from 'firebase/storage'
import { useFileUpload, useFileDelete } from './useFileUpload'

// ...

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
```

Add `mockedDeleteObject.mockReset()` to the existing `beforeEach`'s reset block, then append:

```tsx
describe('useFileDelete', () => {
  it('deletes the file at the given download URL', async () => {
    const fakeRef = { fullPath: 'service-orders/branch-1/reports/old-sumario.pdf' } as never
    mockedRef.mockReturnValue(fakeRef)
    mockedDeleteObject.mockResolvedValue(undefined as never)

    const { result } = renderHook(() => useFileDelete(), { wrapper: createWrapper() })

    await result.current.mutateAsync('https://firebasestorage.googleapis.com/old-sumario.pdf')

    expect(mockedRef).toHaveBeenCalledWith(
      expect.anything(),
      'https://firebasestorage.googleapis.com/old-sumario.pdf',
    )
    expect(mockedDeleteObject).toHaveBeenCalledWith(fakeRef)
  })

  it('surfaces an error when deleteObject rejects', async () => {
    mockedRef.mockReturnValue({} as never)
    mockedDeleteObject.mockRejectedValue(new Error('not-found'))

    const { result } = renderHook(() => useFileDelete(), { wrapper: createWrapper() })

    await expect(
      result.current.mutateAsync('https://example.com/gone.pdf'),
    ).rejects.toThrow('not-found')
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/hooks/useFileUpload.test.tsx`
Expected: FAIL — `useFileDelete` is not exported from `./useFileUpload`.

- [ ] **Step 3: Implement `useFileDelete`**

In `src/hooks/useFileUpload.ts`:

```ts
import { useMutation } from '@tanstack/react-query'
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage'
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

export function useFileDelete() {
  return useMutation({
    mutationFn: async (url: string) => {
      await deleteObject(ref(storage, url))
    },
  })
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/hooks/useFileUpload.test.tsx`
Expected: PASS (5 tests: 3 existing `useFileUpload` + 2 new `useFileDelete`).

- [ ] **Step 5: Commit**

```bash
git add src/hooks/useFileUpload.ts src/hooks/useFileUpload.test.tsx
git commit -m "feat: add useFileDelete hook for removing replaced report files"
```

---

### Task 3: Read-only `ReportSection` (Centro / Orthodontist)

**Files:**
- Create: `src/pages/ServiceOrders/RealDetail/ReportSection.tsx`
- Test: `src/pages/ServiceOrders/RealDetail/ReportSection.test.tsx`

**Interfaces:**
- Consumes: `REPORT_FIELDS` from `./reportFields` (Task 1); `RealServiceOrder` from `@/@types`.
- Produces: `ReportSection({ os: RealServiceOrder })` — default export, no other consumers yet (wired in Task 6).

- [ ] **Step 1: Write the failing test**

Create `src/pages/ServiceOrders/RealDetail/ReportSection.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import ReportSection from './ReportSection'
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

describe('ReportSection', () => {
  it('shows a pending message for each report that has not been sent', () => {
    render(<ReportSection os={makeServiceOrder()} />)

    expect(screen.getByRole('heading', { name: 'Relatório de Programação' })).toBeInTheDocument()
    expect(screen.getAllByText('Aguardando envio')).toHaveLength(2)
  })

  it('shows a link for each report that has been sent', () => {
    render(
      <ReportSection
        os={makeServiceOrder({
          reportSummaryUrl: 'https://storage.test/sumario.pdf',
          reportUrl: 'https://storage.test/alternativa.pdf',
        })}
      />,
    )

    expect(
      screen.getByRole('link', { name: 'Ver arquivo: Relatório do Sumário' }),
    ).toHaveAttribute('href', 'https://storage.test/sumario.pdf')
    expect(
      screen.getByRole('link', { name: 'Ver arquivo: Alternativa do Plano de Tratamento' }),
    ).toHaveAttribute('href', 'https://storage.test/alternativa.pdf')
    expect(screen.queryByText('Aguardando envio')).not.toBeInTheDocument()
  })

  it('shows a link for only the report that has been sent, and a pending message for the other', () => {
    render(
      <ReportSection
        os={makeServiceOrder({ reportSummaryUrl: 'https://storage.test/sumario.pdf' })}
      />,
    )

    expect(
      screen.getByRole('link', { name: 'Ver arquivo: Relatório do Sumário' }),
    ).toHaveAttribute('href', 'https://storage.test/sumario.pdf')
    expect(screen.getByText('Aguardando envio')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/pages/ServiceOrders/RealDetail/ReportSection.test.tsx`
Expected: FAIL — `./ReportSection` does not exist.

- [ ] **Step 3: Implement `ReportSection`**

Create `src/pages/ServiceOrders/RealDetail/ReportSection.tsx`:

```tsx
import type { RealServiceOrder } from '@/@types'
import { REPORT_FIELDS } from './reportFields'

interface ReportSectionProps {
  os: RealServiceOrder
}

export default function ReportSection({ os }: ReportSectionProps) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
        Relatório de Programação
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {REPORT_FIELDS.map(({ field, label }) => (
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
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/pages/ServiceOrders/RealDetail/ReportSection.test.tsx`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/pages/ServiceOrders/RealDetail/ReportSection.tsx src/pages/ServiceOrders/RealDetail/ReportSection.test.tsx
git commit -m "feat: add read-only ReportSection for Centro and Orthodontist"
```

---

### Task 4: `AdminReportFileSlot`

**Files:**
- Create: `src/pages/ServiceOrders/RealDetail/AdminReportFileSlot.tsx`
- Test: `src/pages/ServiceOrders/RealDetail/AdminReportFileSlot.test.tsx`

**Interfaces:**
- Consumes: `Button` (`@/components/Button`, `variant?: 'primary' | 'secondary'`, `isLoading?: boolean`); `FileUpload` (`@/components/Form/FileUpload`, `{ label, value: File | null, onChange: (file: File | null) => void }`).
- Produces: `AdminReportFileSlot({ label: string; url: string | null; onSend: (file: File) => Promise<void> })` — default export. `onSend` rejecting keeps the component in its editing state with an inline error; resolving clears the selected file. Consumed by `AdminReportSection` in Task 5.

Each button/link gets an `aria-label` combining its action and the report's label (e.g. `"Enviar Relatório do Sumário"`) — two slots on the same page would otherwise render identically-labelled controls, which is both a real accessibility problem and what makes them distinguishable in tests.

- [ ] **Step 1: Write the failing tests**

Create `src/pages/ServiceOrders/RealDetail/AdminReportFileSlot.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AdminReportFileSlot from './AdminReportFileSlot'

function makeFile(name: string) {
  return new File(['conteudo'], name, { type: 'application/pdf' })
}

describe('AdminReportFileSlot', () => {
  it('shows a file picker and disabled send button when there is no url yet', () => {
    render(<AdminReportFileSlot label="Relatório do Sumário" url={null} onSend={vi.fn()} />)

    expect(screen.getByLabelText('Relatório do Sumário')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar Relatório do Sumário' })).toBeDisabled()
    expect(
      screen.queryByRole('button', { name: 'Cancelar substituição de Relatório do Sumário' }),
    ).not.toBeInTheDocument()
  })

  it('enables the send button once a file is selected and calls onSend with it', async () => {
    const user = userEvent.setup()
    const onSend = vi.fn().mockResolvedValue(undefined)
    render(<AdminReportFileSlot label="Relatório do Sumário" url={null} onSend={onSend} />)

    await user.upload(screen.getByLabelText('Relatório do Sumário'), makeFile('sumario.pdf'))
    const sendButton = screen.getByRole('button', { name: 'Enviar Relatório do Sumário' })
    expect(sendButton).toBeEnabled()

    await user.click(sendButton)

    await waitFor(() =>
      expect(onSend).toHaveBeenCalledWith(expect.objectContaining({ name: 'sumario.pdf' })),
    )
  })

  it('shows a view link and a Substituir button when a url is already set', () => {
    render(
      <AdminReportFileSlot
        label="Relatório do Sumário"
        url="https://storage.test/sumario.pdf"
        onSend={vi.fn()}
      />,
    )

    expect(
      screen.getByRole('link', { name: 'Ver arquivo: Relatório do Sumário' }),
    ).toHaveAttribute('href', 'https://storage.test/sumario.pdf')
    expect(
      screen.getByRole('button', { name: 'Substituir Relatório do Sumário' }),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Relatório do Sumário')).not.toBeInTheDocument()
  })

  it('switches to the file picker when Substituir is clicked, and back to the link when Cancelar is clicked', async () => {
    const user = userEvent.setup()
    render(
      <AdminReportFileSlot
        label="Relatório do Sumário"
        url="https://storage.test/sumario.pdf"
        onSend={vi.fn()}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Substituir Relatório do Sumário' }))
    expect(screen.getByLabelText('Relatório do Sumário')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Substituir Relatório do Sumário' })).toBeDisabled()

    await user.click(
      screen.getByRole('button', { name: 'Cancelar substituição de Relatório do Sumário' }),
    )
    expect(
      screen.getByRole('link', { name: 'Ver arquivo: Relatório do Sumário' }),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Relatório do Sumário')).not.toBeInTheDocument()
  })

  it('shows an inline error and keeps the selected file when onSend rejects', async () => {
    const user = userEvent.setup()
    const onSend = vi.fn().mockRejectedValue(new Error('network error'))
    render(<AdminReportFileSlot label="Relatório do Sumário" url={null} onSend={onSend} />)

    await user.upload(screen.getByLabelText('Relatório do Sumário'), makeFile('sumario.pdf'))
    await user.click(screen.getByRole('button', { name: 'Enviar Relatório do Sumário' }))

    expect(
      await screen.findByText('Não foi possível enviar o arquivo. Tente novamente.'),
    ).toBeInTheDocument()
    expect(screen.getByText('sumario.pdf')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/pages/ServiceOrders/RealDetail/AdminReportFileSlot.test.tsx`
Expected: FAIL — `./AdminReportFileSlot` does not exist.

- [ ] **Step 3: Implement `AdminReportFileSlot`**

Create `src/pages/ServiceOrders/RealDetail/AdminReportFileSlot.tsx`:

```tsx
import { useState } from 'react'
import Button from '@/components/Button'
import FileUpload from '@/components/Form/FileUpload'

interface AdminReportFileSlotProps {
  label: string
  url: string | null
  onSend: (file: File) => Promise<void>
}

export default function AdminReportFileSlot({ label, url, onSend }: AdminReportFileSlotProps) {
  const [file, setFile] = useState<File | null>(null)
  const [replacing, setReplacing] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [error, setError] = useState(false)

  const editing = !url || replacing
  const actionLabel = url ? 'Substituir' : 'Enviar'

  function handleCancel() {
    setFile(null)
    setError(false)
    setReplacing(false)
  }

  async function handleSend() {
    if (!file) return
    setIsSending(true)
    setError(false)
    try {
      await onSend(file)
      setFile(null)
      setReplacing(false)
    } catch {
      setError(true)
    } finally {
      setIsSending(false)
    }
  }

  if (!editing) {
    return (
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{label}</span>
        <div className="flex items-center gap-3">
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            aria-label={`Ver arquivo: ${label}`}
            className="text-sm text-sky-600 hover:underline dark:text-sky-400"
          >
            Ver arquivo
          </a>
          <Button
            type="button"
            variant="secondary"
            aria-label={`Substituir ${label}`}
            onClick={() => setReplacing(true)}
          >
            Substituir
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <FileUpload label={label} value={file} onChange={setFile} />
      {error && (
        <p className="text-xs text-red-600 dark:text-red-400">
          Não foi possível enviar o arquivo. Tente novamente.
        </p>
      )}
      <div className="flex gap-2">
        <Button
          type="button"
          disabled={!file}
          isLoading={isSending}
          aria-label={`${actionLabel} ${label}`}
          onClick={handleSend}
        >
          {isSending ? 'Enviando...' : actionLabel}
        </Button>
        {url && (
          <Button
            type="button"
            variant="secondary"
            aria-label={`Cancelar substituição de ${label}`}
            onClick={handleCancel}
          >
            Cancelar
          </Button>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/pages/ServiceOrders/RealDetail/AdminReportFileSlot.test.tsx`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add src/pages/ServiceOrders/RealDetail/AdminReportFileSlot.tsx src/pages/ServiceOrders/RealDetail/AdminReportFileSlot.test.tsx
git commit -m "feat: add AdminReportFileSlot for independent per-report send/replace"
```

---

### Task 5: Refactor `AdminReportSection` to persist, transition status, and clean up

**Files:**
- Modify: `src/pages/ServiceOrders/RealDetail/AdminReportSection.tsx`
- Modify: `src/pages/ServiceOrders/RealDetail/AdminReportSection.test.tsx` (full rewrite — the old combined-submit test suite no longer matches the component's behavior)

**Interfaces:**
- Consumes: `useFileUpload`, `useFileDelete` (Task 2, `@/hooks/useFileUpload`); `realServiceOrdersByBranchHooks.useUpdate()` (`@/shared/api/RealServiceOrders`, existing); `REPORT_FIELDS` (Task 1); `AdminReportFileSlot` (Task 4).
- Produces: `AdminReportSection({ os: RealServiceOrder })` — default export, **props changed** from `{ branchId, serviceOrderId }`. Consumed by `RealDetail/index.tsx` in Task 6.

- [ ] **Step 1: Write the failing tests**

Replace the full contents of `src/pages/ServiceOrders/RealDetail/AdminReportSection.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage'
import AdminReportSection from './AdminReportSection'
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
  return new File(['conteudo'], name, { type: 'application/pdf' })
}

function jsonResponse(body: unknown, status = 200) {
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
      <AdminReportSection os={os} />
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

describe('AdminReportSection', () => {
  it('renders the section heading and both file slots', () => {
    renderSection(makeServiceOrder())

    expect(
      screen.getByRole('heading', { name: 'Relatório de Programação' }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Relatório do Sumário')).toBeInTheDocument()
    expect(screen.getByLabelText('Alternativa do Plano de Tratamento')).toBeInTheDocument()
  })

  it('uploads and persists a single report without a status change when the other report is still missing', async () => {
    const user = userEvent.setup()
    renderSection(makeServiceOrder())

    await user.upload(screen.getByLabelText('Relatório do Sumário'), makeFile('sumario.pdf'))
    await user.click(screen.getByRole('button', { name: 'Enviar Relatório do Sumário' }))

    await waitFor(() => expect(fetch).toHaveBeenCalled())

    expect(mockedRef).toHaveBeenCalledWith(
      expect.anything(),
      expect.stringMatching(
        /^service-orders\/branch-1\/os-1\/reports\/[0-9a-f-]{36}-sumario\.pdf$/,
      ),
    )

    const patchCall = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === 'PATCH')
    const body = JSON.parse(patchCall![1]!.body as string)
    expect(patchCall?.[0]).toContain('/service_orders/os-1')
    expect(body.service_order.report_summary_url).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/os-1\/reports\/[0-9a-f-]{36}-sumario\.pdf$/,
    )
    expect(body.service_order.status).toBeUndefined()
    expect(mockedDeleteObject).not.toHaveBeenCalled()
  })

  it('marks the order answered when the second report is persisted', async () => {
    const user = userEvent.setup()
    renderSection(
      makeServiceOrder({ reportSummaryUrl: 'https://storage.test/existing-sumario.pdf' }),
    )

    await user.upload(
      screen.getByLabelText('Alternativa do Plano de Tratamento'),
      makeFile('alternativa.pdf'),
    )
    await user.click(
      screen.getByRole('button', { name: 'Enviar Alternativa do Plano de Tratamento' }),
    )

    await waitFor(() => expect(fetch).toHaveBeenCalled())

    const patchCall = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === 'PATCH')
    const body = JSON.parse(patchCall![1]!.body as string)
    expect(body.service_order.status).toBe('answered')
    expect(body.service_order.report_url).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/os-1\/reports\/[0-9a-f-]{36}-alternativa\.pdf$/,
    )
  })

  it('deletes the previous file after replacing an already-sent report', async () => {
    const user = userEvent.setup()
    const oldUrl = 'https://storage.test/service-orders/branch-1/os-1/reports/OLD-sumario.pdf'
    renderSection(makeServiceOrder({ reportSummaryUrl: oldUrl }))

    await user.click(screen.getByRole('button', { name: 'Substituir Relatório do Sumário' }))
    await user.upload(
      screen.getByLabelText('Relatório do Sumário'),
      makeFile('novo-sumario.pdf'),
    )
    await user.click(screen.getByRole('button', { name: 'Substituir Relatório do Sumário' }))

    await waitFor(() => expect(fetch).toHaveBeenCalled())
    await waitFor(() => expect(mockedDeleteObject).toHaveBeenCalled())

    expect(mockedRef).toHaveBeenCalledWith(expect.anything(), oldUrl)
  })

  it('keeps the selected file and does not delete anything when persisting fails', async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ error: 'server error' }, 500))
    renderSection(makeServiceOrder())

    await user.upload(screen.getByLabelText('Relatório do Sumário'), makeFile('sumario.pdf'))
    await user.click(screen.getByRole('button', { name: 'Enviar Relatório do Sumário' }))

    expect(
      await screen.findByText('Não foi possível enviar o arquivo. Tente novamente.'),
    ).toBeInTheDocument()
    expect(screen.getByText('sumario.pdf')).toBeInTheDocument()
    expect(mockedDeleteObject).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/pages/ServiceOrders/RealDetail/AdminReportSection.test.tsx`
Expected: FAIL — the current component still takes `{ branchId, serviceOrderId }` props and has no per-field slots, so `getByLabelText`/role queries above won't resolve as written (and `os={...}` isn't a prop it accepts).

- [ ] **Step 3: Rewrite `AdminReportSection`**

Replace the full contents of `src/pages/ServiceOrders/RealDetail/AdminReportSection.tsx`:

```tsx
import { useFileDelete, useFileUpload } from '@/hooks/useFileUpload'
import { realServiceOrdersByBranchHooks } from '@/shared/api/RealServiceOrders'
import type { RealServiceOrder } from '@/@types'
import { REPORT_FIELDS } from './reportFields'
import AdminReportFileSlot from './AdminReportFileSlot'

interface AdminReportSectionProps {
  os: RealServiceOrder
}

export default function AdminReportSection({ os }: AdminReportSectionProps) {
  const uploadFile = useFileUpload()
  const deleteFile = useFileDelete()
  const updateServiceOrder = realServiceOrdersByBranchHooks.useUpdate()

  async function handleSend(field: 'reportSummaryUrl' | 'reportUrl', file: File) {
    const oldUrl = os[field]
    const path = `service-orders/${os.branchId}/${os.id}/reports/${crypto.randomUUID()}-${file.name}`
    const newUrl = await uploadFile.mutateAsync({ file, path })

    const otherField = field === 'reportUrl' ? 'reportSummaryUrl' : 'reportUrl'
    const bothPresentAfterThis = Boolean(os[otherField])

    const input: Partial<RealServiceOrder> =
      field === 'reportSummaryUrl' ? { reportSummaryUrl: newUrl } : { reportUrl: newUrl }
    if (bothPresentAfterThis) {
      input.status = 'answered'
    }

    await updateServiceOrder.mutateAsync({ id: os.id, input })

    if (oldUrl) {
      deleteFile.mutate(oldUrl)
    }
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
        Relatório de Programação
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {REPORT_FIELDS.map(({ field, label }) => (
          <AdminReportFileSlot
            key={field}
            label={label}
            url={os[field]}
            onSend={(file) => handleSend(field, file)}
          />
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/pages/ServiceOrders/RealDetail/AdminReportSection.test.tsx`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add src/pages/ServiceOrders/RealDetail/AdminReportSection.tsx src/pages/ServiceOrders/RealDetail/AdminReportSection.test.tsx
git commit -m "refactor: persist and replace report files in AdminReportSection"
```

---

### Task 6: Wire report sections into the Service Order detail page

**Files:**
- Modify: `src/pages/ServiceOrders/RealDetail/index.tsx`
- Modify: `src/pages/ServiceOrders/RealDetail/index.test.tsx`

**Interfaces:**
- Consumes: `AdminReportSection` (Task 5, now takes `{ os }`); `ReportSection` (Task 3, takes `{ os }`).

- [ ] **Step 1: Update the failing/changed tests**

In `src/pages/ServiceOrders/RealDetail/index.test.tsx`, add the two new report fields to `RAW_SERVICE_ORDER` (after `profile_teleradiography`, before `created_at`):

```ts
  report_url: null,
  report_summary_url: null,
```

Replace the existing `'does not show the admin report upload section for a documentation_center viewer'` test with:

```tsx
  it('shows the read-only report section instead of the admin upload UI for a documentation_center viewer', async () => {
    renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    expect(
      screen.getByRole('heading', { name: 'Relatório de Programação' }),
    ).toBeInTheDocument()
    expect(screen.getAllByText('Aguardando envio')).toHaveLength(2)
    expect(screen.queryByLabelText('Relatório do Sumário')).not.toBeInTheDocument()
  })

  it('shows the read-only report section for the orthodontist who owns the order', async () => {
    mockedUseAuth.mockReturnValue({
      user: { uid: 'firebase_123456' } as never,
      role: 'orthodontist',
      loading: false,
      signIn: vi.fn(),
      signOut: vi.fn(),
    })
    renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    expect(
      screen.getByRole('heading', { name: 'Relatório de Programação' }),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Relatório do Sumário')).not.toBeInTheDocument()
  })
```

(Leave `'shows the admin report upload section only when viewed by admin'` as-is — still accurate.)

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/pages/ServiceOrders/RealDetail/index.test.tsx`
Expected: FAIL — the documentation_center case currently asserts the "Relatório de Programação" heading is *absent*; the page still renders nothing for non-admin roles.

- [ ] **Step 3: Wire both sections into the detail page**

In `src/pages/ServiceOrders/RealDetail/index.tsx`, add the import:

```tsx
import ReportSection from './ReportSection'
```

Replace:

```tsx
      {role === 'admin' && (
        <AdminReportSection branchId={os.branchId} serviceOrderId={os.id} />
      )}
```

with:

```tsx
      {role === 'admin' ? <AdminReportSection os={os} /> : <ReportSection os={os} />}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/pages/ServiceOrders/RealDetail/index.test.tsx`
Expected: PASS (all tests, including the two updated/added ones).

- [ ] **Step 5: Full verification and commit**

Run the whole suite, lint, and typecheck to confirm nothing else broke:

```bash
npx vitest run
npm run lint
npx tsc -p tsconfig.app.json
```

Expected: all green.

```bash
git add src/pages/ServiceOrders/RealDetail/index.tsx src/pages/ServiceOrders/RealDetail/index.test.tsx
git commit -m "feat: wire report sections into Service Order detail page"
```
