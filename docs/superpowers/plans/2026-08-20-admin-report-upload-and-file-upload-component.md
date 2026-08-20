# Admin Report Upload + Drag-and-Drop File Upload Component Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a reusable drag-and-drop `FileUpload` form component, retrofit it onto Centro's three existing exam-file inputs, and use it to rebuild Admin's "Relatório de Programação" report-upload section on the OS Detail page — uploads only, no backend persistence yet (the real backend has no report fields).

**Architecture:** `FileUpload` is a new, storage-agnostic Form primitive (`src/components/Form/FileUpload.tsx`) that only selects a `File | null` via a controlled `value`/`onChange` pair — the same shape `SearchSelect` already uses, so it composes with React Hook Form's `Controller`. It never uploads; callers own upload timing, exactly as today. Centro's Nova page swaps its three raw `<input type="file">` fields for it (fixing a latent `FileList` vs. single-`File` type mismatch along the way). A new `AdminReportSection` component consumes it for two new fields and is mounted on `RealServiceOrderDetailPage` only when `role === 'admin'`.

**Tech Stack:** React + TypeScript, React Hook Form + Zod, TanStack Query (`useFileUpload` mutation, unchanged), Firebase Storage, Vitest + Testing Library (`fireEvent`, `userEvent`).

## Global Constraints

- New code must not use `unknown` as a type.
- `FileUpload` must be a controlled component (`value`/`onChange`), not `register`-based — matches `SearchSelect`'s existing pattern (`src/components/Form/SearchSelect.tsx`) so it composes with `Controller`.
- `FileUpload`'s underlying `<input type="file">` must be accessibly labelled via `htmlFor`/`id` pointing at it, so `screen.getByLabelText(label)` resolves it directly — Centro's existing `Nova/index.test.tsx` suite depends on this continuing to work unmodified after the retrofit.
- The admin report section must never call any backend persistence endpoint — Firebase Storage upload only, with an explicit code comment marking this as temporary pending backend report fields (tracked in `CLAUDE.md`'s Open Decisions).
- `npm run lint` has zero-warnings tolerance; `npm run build` runs `tsc` before bundling. Both must pass before any task is considered done.

---

### Task 1: Build the `FileUpload` component

**Files:**
- Create: `src/components/Form/FileUpload.tsx`
- Test: `src/components/Form/FileUpload.test.tsx`

**Interfaces:**
- Produces: `FileUpload` default export — `{ label: string; value: File | null; onChange: (file: File | null) => void; error?: string; accept?: string }`. Consumed by Task 2 (Centro's Nova page) and Task 3 (`AdminReportSection`).

- [ ] **Step 1: Write the failing tests**

Create `src/components/Form/FileUpload.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FileUpload from './FileUpload'

function makeFile(name: string) {
  return new File(['conteudo'], name, { type: 'application/octet-stream' })
}

describe('FileUpload', () => {
  it('shows placeholder text when no file is selected', () => {
    render(<FileUpload label="Relatório do Sumário" value={null} onChange={vi.fn()} />)

    expect(
      screen.getByText('Arraste um arquivo aqui ou clique para selecionar'),
    ).toBeInTheDocument()
  })

  it('shows the selected file name instead of the placeholder', () => {
    const file = makeFile('sumario.pdf')
    render(<FileUpload label="Relatório do Sumário" value={file} onChange={vi.fn()} />)

    expect(screen.getByText('sumario.pdf')).toBeInTheDocument()
    expect(
      screen.queryByText('Arraste um arquivo aqui ou clique para selecionar'),
    ).not.toBeInTheDocument()
  })

  it('calls onChange with the picked file when a file is selected via the file input', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    render(<FileUpload label="Relatório do Sumário" value={null} onChange={handleChange} />)
    const file = makeFile('sumario.pdf')

    await user.upload(screen.getByLabelText('Relatório do Sumário'), file)

    expect(handleChange).toHaveBeenCalledWith(file)
  })

  it('calls onChange with the dropped file when a file is dropped on the zone', () => {
    const handleChange = vi.fn()
    render(<FileUpload label="Relatório do Sumário" value={null} onChange={handleChange} />)
    const file = makeFile('sumario.pdf')

    fireEvent.drop(screen.getByRole('button', { name: 'Relatório do Sumário' }), {
      dataTransfer: { files: [file] },
    })

    expect(handleChange).toHaveBeenCalledWith(file)
  })

  it('calls onChange with null when the remove button is clicked, without reopening the picker', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, 'click')
    const file = makeFile('sumario.pdf')
    render(<FileUpload label="Relatório do Sumário" value={file} onChange={handleChange} />)

    await user.click(screen.getByRole('button', { name: 'Remover sumario.pdf' }))

    expect(handleChange).toHaveBeenCalledWith(null)
    expect(clickSpy).not.toHaveBeenCalled()
    clickSpy.mockRestore()
  })

  it('opens the file picker when Enter is pressed on the drop zone', () => {
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, 'click')
    render(<FileUpload label="Relatório do Sumário" value={null} onChange={vi.fn()} />)

    fireEvent.keyDown(screen.getByRole('button', { name: 'Relatório do Sumário' }), {
      key: 'Enter',
    })

    expect(clickSpy).toHaveBeenCalled()
    clickSpy.mockRestore()
  })

  it('shows an error message associated with the drop zone via aria-describedby', () => {
    render(
      <FileUpload
        label="Relatório do Sumário"
        value={null}
        onChange={vi.fn()}
        error="Envie o relatório do sumário."
      />,
    )

    const dropzone = screen.getByRole('button', { name: 'Relatório do Sumário' })
    const errorMessage = screen.getByText('Envie o relatório do sumário.')
    expect(dropzone).toHaveAttribute('aria-describedby', errorMessage.id)
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test -- src/components/Form/FileUpload.test.tsx`
Expected: FAIL — `./FileUpload` does not exist yet.

- [ ] **Step 3: Implement the component**

Create `src/components/Form/FileUpload.tsx`:

```tsx
import { useId, useRef, useState, type DragEvent, type KeyboardEvent, type MouseEvent } from 'react'
import { cn } from '@/utils/cn'

interface FileUploadProps {
  label: string
  value: File | null
  onChange: (file: File | null) => void
  error?: string
  accept?: string
}

export default function FileUpload({ label, value, onChange, error, accept }: FileUploadProps) {
  const inputId = useId()
  const errorId = `${inputId}-error`
  const inputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)

  function openPicker() {
    inputRef.current?.click()
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setIsDragging(false)
    const file = event.dataTransfer.files[0]
    if (file) onChange(file)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      openPicker()
    }
  }

  function handleRemove(event: MouseEvent) {
    event.stopPropagation()
    onChange(null)
  }

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="text-sm font-medium text-gray-700 dark:text-gray-300">
        {label}
      </label>
      <div
        role="button"
        tabIndex={0}
        aria-label={label}
        aria-describedby={error ? errorId : undefined}
        onClick={openPicker}
        onKeyDown={handleKeyDown}
        onDragOver={(event) => {
          event.preventDefault()
          setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-6 text-center text-sm outline-none',
          isDragging
            ? 'border-sky-500 bg-sky-50 dark:bg-sky-950'
            : 'border-gray-300 dark:border-gray-600',
          error && 'border-red-500 dark:border-red-500',
        )}
      >
        {value ? (
          <div className="flex items-center gap-2 text-gray-900 dark:text-gray-100">
            <span>{value.name}</span>
            <button
              type="button"
              onClick={handleRemove}
              aria-label={`Remover ${value.name}`}
              className="text-gray-500 hover:text-red-500 dark:text-gray-400"
            >
              ✕
            </button>
          </div>
        ) : (
          <span className="text-gray-500 dark:text-gray-400">
            Arraste um arquivo aqui ou clique para selecionar
          </span>
        )}
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={accept}
          className="hidden"
          onChange={(event) => onChange(event.target.files?.[0] ?? null)}
        />
      </div>
      {error && (
        <p id={errorId} className="text-xs text-red-500">
          {error}
        </p>
      )}
    </div>
  )
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm test -- src/components/Form/FileUpload.test.tsx`
Expected: PASS (all 7 tests)

- [ ] **Step 5: Commit**

```bash
git add src/components/Form/FileUpload.tsx src/components/Form/FileUpload.test.tsx
git commit -m "feat: add reusable drag-and-drop FileUpload form component"
```

---

### Task 2: Retrofit Centro's Nova page onto `FileUpload`

**Files:**
- Modify: `src/pages/Centro/ServiceOrders/Nova/index.tsx`

**Interfaces:**
- Consumes: `FileUpload` (Task 1) from `@/components/Form/FileUpload`.
- Produces: no change to `NewServiceOrderPage`'s external behavior — same labels, same validation messages, same submit payload. `src/pages/Centro/ServiceOrders/Nova/index.test.tsx` is not modified by this task and must pass unchanged both before and after.

This is a behavior-preserving refactor, not new functionality — the existing test suite already fully specifies the desired behavior (labels, validation messages, upload paths, submit payload), and it must keep passing verbatim. There is no new "red" test to write; the safety net is running that suite before and after the change.

- [ ] **Step 1: Confirm the baseline is green**

Run: `npm test -- src/pages/Centro/ServiceOrders/Nova/index.test.tsx`
Expected: PASS (all tests, against the current raw-`<input type="file">` implementation)

- [ ] **Step 2: Swap the Zod schema's file fields from `FileList` to `File`**

In `src/pages/Centro/ServiceOrders/Nova/index.tsx`, replace:

```tsx
  upperArchScan: z
    .instanceof(FileList)
    .refine((files) => files.length > 0, 'Envie o escaneamento do arco superior.'),
  lowerArchScan: z
    .instanceof(FileList)
    .refine((files) => files.length > 0, 'Envie o escaneamento do arco inferior.'),
  cephalometric: z
    .instanceof(FileList)
    .refine((files) => files.length > 0, 'Envie a telerradiografia de perfil.'),
```

With:

```tsx
  upperArchScan: z.instanceof(File, { message: 'Envie o escaneamento do arco superior.' }),
  lowerArchScan: z.instanceof(File, { message: 'Envie o escaneamento do arco inferior.' }),
  cephalometric: z.instanceof(File, { message: 'Envie a telerradiografia de perfil.' }),
```

- [ ] **Step 3: Fix the submit handler to read `File` directly, not `FileList[0]`**

Replace:

```tsx
    let upperArchScan: string
    let lowerArchScan: string
    let cephalometric: string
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
```

With:

```tsx
    let upperArchScan: string
    let lowerArchScan: string
    let cephalometric: string
    try {
      ;[upperArchScan, lowerArchScan, cephalometric] = await Promise.all([
        upperArchUpload.mutateAsync({
          file: values.upperArchScan,
          path: `service-orders/${branchId}/${crypto.randomUUID()}-${values.upperArchScan.name}`,
        }),
        lowerArchUpload.mutateAsync({
          file: values.lowerArchScan,
          path: `service-orders/${branchId}/${crypto.randomUUID()}-${values.lowerArchScan.name}`,
        }),
        teleRxUpload.mutateAsync({
          file: values.cephalometric,
          path: `service-orders/${branchId}/${crypto.randomUUID()}-${values.cephalometric.name}`,
        }),
      ])
    } catch {
      setUploadError(true)
      return
    }
```

- [ ] **Step 4: Swap the three raw file inputs for `Controller` + `FileUpload`**

Add `FileUpload` to the imports:

```tsx
import FileUpload from '@/components/Form/FileUpload'
```

Replace:

```tsx
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="upperArchScan"
              className="text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Envio do escaneamento do arco superior
            </label>
            <input id="upperArchScan" type="file" {...register('upperArchScan')} />
            {errors.upperArchScan && (
              <p className="text-xs text-red-500">{errors.upperArchScan.message}</p>
            )}
          </div>
          <div className="flex flex-col gap-1">
            <label
              htmlFor="lowerArchScan"
              className="text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Envio do escaneamento do arco inferior
            </label>
            <input id="lowerArchScan" type="file" {...register('lowerArchScan')} />
            {errors.lowerArchScan && (
              <p className="text-xs text-red-500">{errors.lowerArchScan.message}</p>
            )}
          </div>
          <div className="flex flex-col gap-1">
            <label
              htmlFor="cephalometric"
              className="text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Envio telerradiografia de perfil
            </label>
            <input id="cephalometric" type="file" {...register('cephalometric')} />
            {errors.cephalometric && (
              <p className="text-xs text-red-500">{errors.cephalometric.message}</p>
            )}
          </div>
        </div>
```

With:

```tsx
        <div className="grid gap-4 sm:grid-cols-3">
          <Controller
            name="upperArchScan"
            control={control}
            render={({ field }) => (
              <FileUpload
                label="Envio do escaneamento do arco superior"
                value={field.value ?? null}
                onChange={field.onChange}
                error={errors.upperArchScan?.message}
              />
            )}
          />
          <Controller
            name="lowerArchScan"
            control={control}
            render={({ field }) => (
              <FileUpload
                label="Envio do escaneamento do arco inferior"
                value={field.value ?? null}
                onChange={field.onChange}
                error={errors.lowerArchScan?.message}
              />
            )}
          />
          <Controller
            name="cephalometric"
            control={control}
            render={({ field }) => (
              <FileUpload
                label="Envio telerradiografia de perfil"
                value={field.value ?? null}
                onChange={field.onChange}
                error={errors.cephalometric?.message}
              />
            )}
          />
        </div>
```

`register` is still used elsewhere in this file (`patientName`, `age`, `number`, `planningOpinion`) — do not remove its import or its `useForm` destructure.

- [ ] **Step 5: Run the existing test suite to verify it still passes unchanged**

Run: `npm test -- src/pages/Centro/ServiceOrders/Nova/index.test.tsx`
Expected: PASS (all tests — same count as Step 1's baseline, no test file changes)

- [ ] **Step 6: Commit**

```bash
git add src/pages/Centro/ServiceOrders/Nova/index.tsx
git commit -m "refactor: retrofit Centro's exam-file inputs onto FileUpload"
```

---

### Task 3: Build `AdminReportSection`

**Files:**
- Create: `src/pages/ServiceOrders/RealDetail/AdminReportSection.tsx`
- Test: `src/pages/ServiceOrders/RealDetail/AdminReportSection.test.tsx`

**Interfaces:**
- Consumes: `FileUpload` (Task 1); `useFileUpload` (existing, `@/hooks/useFileUpload`); `Button` (existing, `@/components/Button`); `toast` from `sonner`.
- Produces: `AdminReportSection` default export — `{ branchId: string }`. Consumed by Task 4.

- [ ] **Step 1: Write the failing tests**

Create `src/pages/ServiceOrders/RealDetail/AdminReportSection.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage'
import { toast } from 'sonner'
import AdminReportSection from './AdminReportSection'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null }, storage: {} }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('firebase/storage', () => ({
  ref: vi.fn(),
  uploadBytes: vi.fn(),
  getDownloadURL: vi.fn(),
}))

const mockedRef = vi.mocked(ref)
const mockedUploadBytes = vi.mocked(uploadBytes)
const mockedGetDownloadURL = vi.mocked(getDownloadURL)

function makeFile(name: string) {
  return new File(['conteudo'], name, { type: 'application/pdf' })
}

function renderSection(branchId = 'branch-1') {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <AdminReportSection branchId={branchId} />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  mockedRef.mockReset()
  mockedUploadBytes.mockReset()
  mockedGetDownloadURL.mockReset()
  mockedRef.mockImplementation((_storage, path) => ({ fullPath: path }) as never)
  mockedUploadBytes.mockResolvedValue({} as never)
  mockedGetDownloadURL.mockImplementation(
    async (fileRef) => `https://storage.test/${(fileRef as { fullPath: string }).fullPath}`,
  )
  vi.mocked(toast.success).mockClear()
  vi.mocked(toast.error).mockClear()
})

describe('AdminReportSection', () => {
  it('renders the section heading and both file fields', () => {
    renderSection()

    expect(
      screen.getByRole('heading', { name: 'Relatório de Programação' }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Relatório do Sumário')).toBeInTheDocument()
    expect(screen.getByLabelText('Alternativa do Plano de Tratamento')).toBeInTheDocument()
  })

  it('disables the send button until both files are selected', async () => {
    const user = userEvent.setup()
    renderSection()

    expect(screen.getByRole('button', { name: 'Enviar Relatórios' })).toBeDisabled()

    await user.upload(screen.getByLabelText('Relatório do Sumário'), makeFile('sumario.pdf'))
    expect(screen.getByRole('button', { name: 'Enviar Relatórios' })).toBeDisabled()

    await user.upload(
      screen.getByLabelText('Alternativa do Plano de Tratamento'),
      makeFile('alternativa.pdf'),
    )
    expect(screen.getByRole('button', { name: 'Enviar Relatórios' })).toBeEnabled()
  })

  it('uploads both files to Firebase Storage under the branch, shows a success toast, and clears the fields', async () => {
    const user = userEvent.setup()
    renderSection('branch-1')

    await user.upload(screen.getByLabelText('Relatório do Sumário'), makeFile('sumario.pdf'))
    await user.upload(
      screen.getByLabelText('Alternativa do Plano de Tratamento'),
      makeFile('alternativa.pdf'),
    )
    await user.click(screen.getByRole('button', { name: 'Enviar Relatórios' }))

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Relatórios enviados com sucesso.'),
    )

    expect(mockedUploadBytes).toHaveBeenCalledTimes(2)
    expect(mockedRef).toHaveBeenCalledWith(
      expect.anything(),
      expect.stringMatching(/^service-orders\/branch-1\/reports\/[0-9a-f-]{36}-sumario\.pdf$/),
    )
    expect(mockedRef).toHaveBeenCalledWith(
      expect.anything(),
      expect.stringMatching(
        /^service-orders\/branch-1\/reports\/[0-9a-f-]{36}-alternativa\.pdf$/,
      ),
    )
    expect(screen.queryByText('sumario.pdf')).not.toBeInTheDocument()
    expect(screen.queryByText('alternativa.pdf')).not.toBeInTheDocument()
  })

  it('shows an inline error and keeps the selected files when a file upload fails', async () => {
    const user = userEvent.setup()
    mockedUploadBytes.mockRejectedValueOnce(new Error('network error'))
    renderSection()

    await user.upload(screen.getByLabelText('Relatório do Sumário'), makeFile('sumario.pdf'))
    await user.upload(
      screen.getByLabelText('Alternativa do Plano de Tratamento'),
      makeFile('alternativa.pdf'),
    )
    await user.click(screen.getByRole('button', { name: 'Enviar Relatórios' }))

    expect(
      await screen.findByText('Não foi possível enviar os relatórios. Tente novamente.'),
    ).toBeInTheDocument()
    expect(screen.getByText('sumario.pdf')).toBeInTheDocument()
    expect(toast.success).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test -- src/pages/ServiceOrders/RealDetail/AdminReportSection.test.tsx`
Expected: FAIL — `./AdminReportSection` does not exist yet.

- [ ] **Step 3: Implement the component**

Create `src/pages/ServiceOrders/RealDetail/AdminReportSection.tsx`:

```tsx
import { useState } from 'react'
import { toast } from 'sonner'
import { useFileUpload } from '@/hooks/useFileUpload'
import Button from '@/components/Button'
import FileUpload from '@/components/Form/FileUpload'

interface AdminReportSectionProps {
  branchId: string
}

export default function AdminReportSection({ branchId }: AdminReportSectionProps) {
  const [summaryReport, setSummaryReport] = useState<File | null>(null)
  const [treatmentPlanAlternative, setTreatmentPlanAlternative] = useState<File | null>(null)
  const [uploadError, setUploadError] = useState(false)
  const summaryUpload = useFileUpload()
  const treatmentPlanUpload = useFileUpload()

  const isSending = summaryUpload.isPending || treatmentPlanUpload.isPending
  const canSend = Boolean(summaryReport) && Boolean(treatmentPlanAlternative)

  async function handleSend() {
    if (!summaryReport || !treatmentPlanAlternative) return
    setUploadError(false)

    try {
      // Uploads are real (Firebase Storage); persistence is not. The real
      // ServiceOrder model has no report fields yet (see CLAUDE.md's Open
      // Decisions) — once they exist, add a mutation here to PATCH the two
      // resulting URLs onto the service order. Until then this is
      // upload-only and nothing is saved.
      await Promise.all([
        summaryUpload.mutateAsync({
          file: summaryReport,
          path: `service-orders/${branchId}/reports/${crypto.randomUUID()}-${summaryReport.name}`,
        }),
        treatmentPlanUpload.mutateAsync({
          file: treatmentPlanAlternative,
          path: `service-orders/${branchId}/reports/${crypto.randomUUID()}-${treatmentPlanAlternative.name}`,
        }),
      ])
    } catch {
      setUploadError(true)
      return
    }

    toast.success('Relatórios enviados com sucesso.')
    setSummaryReport(null)
    setTreatmentPlanAlternative(null)
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
        Relatório de Programação
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <FileUpload
          label="Relatório do Sumário"
          value={summaryReport}
          onChange={setSummaryReport}
        />
        <FileUpload
          label="Alternativa do Plano de Tratamento"
          value={treatmentPlanAlternative}
          onChange={setTreatmentPlanAlternative}
        />
      </div>
      {uploadError && (
        <p className="mt-4 text-sm text-red-600 dark:text-red-400">
          Não foi possível enviar os relatórios. Tente novamente.
        </p>
      )}
      <div className="mt-4 flex justify-end">
        <Button type="button" disabled={!canSend} isLoading={isSending} onClick={handleSend}>
          {isSending ? 'Enviando...' : 'Enviar Relatórios'}
        </Button>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm test -- src/pages/ServiceOrders/RealDetail/AdminReportSection.test.tsx`
Expected: PASS (all 4 tests)

- [ ] **Step 5: Commit**

```bash
git add src/pages/ServiceOrders/RealDetail/AdminReportSection.tsx src/pages/ServiceOrders/RealDetail/AdminReportSection.test.tsx
git commit -m "feat: add AdminReportSection (upload-only, no backend persistence yet)"
```

---

### Task 4: Wire `AdminReportSection` into the OS Detail page for admin

**Files:**
- Modify: `src/pages/ServiceOrders/RealDetail/index.tsx`
- Modify: `src/pages/ServiceOrders/RealDetail/index.test.tsx`

**Interfaces:**
- Consumes: `AdminReportSection` (Task 3) from `./AdminReportSection`; `role` (existing, from `useAuth()`, already destructured in this file); `os.branchId` (existing `RealServiceOrder` field).
- Produces: `/admin/relatorios/:id` now shows the report section below "Dados da requisição"; Centro/Orthodontist routes (`/centro/ordens-de-servico/:id`, `/orto/:id`) do not, since they mount the same component with a different `role`.

- [ ] **Step 1: Write the failing tests**

In `src/pages/ServiceOrders/RealDetail/index.test.tsx`, add these two tests inside the existing `describe('RealServiceOrderDetailPage', ...)` block (after the last existing test):

```tsx
  it('shows the admin report upload section only when viewed by admin', async () => {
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
  })

  it('does not show the admin report upload section for a documentation_center viewer', async () => {
    renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    expect(
      screen.queryByRole('heading', { name: 'Relatório de Programação' }),
    ).not.toBeInTheDocument()
  })
```

The second test relies on this file's existing `beforeEach`, which already mocks `useAuth` to return `role: 'documentation_center'` by default — no extra setup needed.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test -- src/pages/ServiceOrders/RealDetail/index.test.tsx`
Expected: The new "shows the admin report upload section..." test FAILS (no such heading renders yet); the "does not show..." test passes trivially (nothing renders it today) — that's expected, it becomes a real assertion once Step 3 lands.

- [ ] **Step 3: Wire the section into the page**

In `src/pages/ServiceOrders/RealDetail/index.tsx`, add the import:

```tsx
import AdminReportSection from './AdminReportSection'
```

Replace the end of the component's return statement:

```tsx
        <div className="mt-4 flex flex-wrap gap-4 text-sm">
          {os.upperArch && (
            <a
              href={os.upperArch}
              target="_blank"
              rel="noreferrer"
              className="text-sky-600 hover:underline dark:text-sky-400"
            >
              📎 Arco superior
            </a>
          )}
          {os.lowerArch && (
            <a
              href={os.lowerArch}
              target="_blank"
              rel="noreferrer"
              className="text-sky-600 hover:underline dark:text-sky-400"
            >
              📎 Arco inferior
            </a>
          )}
          {os.profileTeleradiography && (
            <a
              href={os.profileTeleradiography}
              target="_blank"
              rel="noreferrer"
              className="text-sky-600 hover:underline dark:text-sky-400"
            >
              📎 Telerradiografia
            </a>
          )}
        </div>
      </div>
    </div>
  )
}
```

With:

```tsx
        <div className="mt-4 flex flex-wrap gap-4 text-sm">
          {os.upperArch && (
            <a
              href={os.upperArch}
              target="_blank"
              rel="noreferrer"
              className="text-sky-600 hover:underline dark:text-sky-400"
            >
              📎 Arco superior
            </a>
          )}
          {os.lowerArch && (
            <a
              href={os.lowerArch}
              target="_blank"
              rel="noreferrer"
              className="text-sky-600 hover:underline dark:text-sky-400"
            >
              📎 Arco inferior
            </a>
          )}
          {os.profileTeleradiography && (
            <a
              href={os.profileTeleradiography}
              target="_blank"
              rel="noreferrer"
              className="text-sky-600 hover:underline dark:text-sky-400"
            >
              📎 Telerradiografia
            </a>
          )}
        </div>
      </div>

      {role === 'admin' && <AdminReportSection branchId={os.branchId} />}
    </div>
  )
}
```

`role` is already destructured at the top of this component (`const { role, user } = useAuth()`) — no change needed there.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm test -- src/pages/ServiceOrders/RealDetail/index.test.tsx`
Expected: PASS (all tests, including the two new ones)

- [ ] **Step 5: Commit**

```bash
git add src/pages/ServiceOrders/RealDetail/index.tsx src/pages/ServiceOrders/RealDetail/index.test.tsx
git commit -m "feat: show the admin report upload section on the OS detail page"
```

---

## Self-Review Notes

- **Spec coverage:** Section A (FileUpload component) → Task 1. Section B (Centro retrofit) → Task 2. Section C (AdminReportSection + wiring, upload-only with a flagged temporary-persistence comment) → Tasks 3–4. Non-goals respected: no backend persistence call anywhere in Task 3/4's code, no read-only report view added for Centro/Orto, no multi-file support, no `accept` restriction set at either call site, `useFileUpload` untouched.
- **Placeholder scan:** No TBDs; every step shows literal code.
- **Type consistency:** `FileUpload`'s `{ label, value, onChange, error, accept }` props (Task 1) are used identically by Task 2's three `Controller` renders and Task 3's two direct uses. `AdminReportSection`'s `{ branchId: string }` prop (Task 3) matches exactly how Task 4 calls it (`os.branchId`, a `string` per `RealServiceOrder`). `role === 'admin'` matches the `Role` union already used throughout this codebase (`admin | documentation_center | orthodontist`).
