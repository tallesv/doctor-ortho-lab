# File Upload Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the placeholder "just use the filename" behavior in the New Service Order form with real uploads to Firebase Storage, and make the OS Detail page's file display work with real URLs instead of plain filenames.

**Architecture:** A new, reusable `useFileUpload` hook (built on `@tanstack/react-query`'s `useMutation`, matching every other mutation in this codebase) wraps Firebase Storage's `uploadBytes`/`getDownloadURL`. The New Service Order form calls it three times — once per file field, so all three can upload in parallel with independent loading/error state — orchestrating all three uploads to complete before creating the Service Order. The OS Detail page, which only ever *renders* whatever URL is already on a `ServiceOrder`, needs no dependency on the hook at all — it's a separate, independent fix.

**Tech Stack:** React + TypeScript, `@tanstack/react-query`, `firebase/storage`, Vitest + React Testing Library, MSW (for the still-mocked Service Orders domain).

## Global Constraints

- All UI text is Brazilian Portuguese (pt-BR).
- Storage path convention: `service-orders/{branchId}/{crypto.randomUUID()}-{file.name}`.
- No upload progress bar/percentage. No client-side file-size/type validation beyond the existing required-file Zod checks. No retry-only-the-failed-file logic — any upload failure blocks the whole submit; the user re-submits, which re-attempts all three.
- Every task must leave `npm run build` (tsc), `npm test`, and `npm run lint` green before its commit.

---

### Task 1: `useFileUpload` hook

**Files:**
- Create: `src/hooks/useFileUpload.ts`
- Test: `src/hooks/useFileUpload.test.ts`

**Interfaces:**
- Produces: `useFileUpload(): UseMutationResult<string, Error, { file: File; path: string }>` — a TanStack Query mutation whose `mutateAsync({ file, path })` resolves to the uploaded file's download URL. Task 2 consumes this directly, calling it three times (once per file field).

- [ ] **Step 1: Write the failing tests**

Create `src/hooks/useFileUpload.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage'
import { useFileUpload } from './useFileUpload'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: {}, storage: {} }))
vi.mock('firebase/storage', () => ({
  ref: vi.fn(),
  uploadBytes: vi.fn(),
  getDownloadURL: vi.fn(),
}))

const mockedRef = vi.mocked(ref)
const mockedUploadBytes = vi.mocked(uploadBytes)
const mockedGetDownloadURL = vi.mocked(getDownloadURL)

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

describe('useFileUpload', () => {
  beforeEach(() => {
    mockedRef.mockReset()
    mockedUploadBytes.mockReset()
    mockedGetDownloadURL.mockReset()
  })

  it('uploads the file and resolves with the download URL', async () => {
    const fakeRef = { fullPath: 'service-orders/branch-1/abc-scan.jpg' } as never
    mockedRef.mockReturnValue(fakeRef)
    mockedUploadBytes.mockResolvedValue({} as never)
    mockedGetDownloadURL.mockResolvedValue('https://firebasestorage.googleapis.com/scan.jpg')

    const { result } = renderHook(() => useFileUpload(), { wrapper: createWrapper() })
    const file = new File(['conteudo'], 'scan.jpg', { type: 'image/jpeg' })

    const url = await result.current.mutateAsync({
      file,
      path: 'service-orders/branch-1/abc-scan.jpg',
    })

    expect(mockedUploadBytes).toHaveBeenCalledWith(fakeRef, file)
    expect(mockedGetDownloadURL).toHaveBeenCalledWith(fakeRef)
    expect(url).toBe('https://firebasestorage.googleapis.com/scan.jpg')
  })

  it('exposes isPending while the upload is in flight', async () => {
    let resolveUpload: (value: unknown) => void = () => {}
    mockedRef.mockReturnValue({} as never)
    mockedUploadBytes.mockReturnValue(
      new Promise((resolve) => {
        resolveUpload = resolve
      }),
    )
    mockedGetDownloadURL.mockResolvedValue('https://example.com/file.jpg')

    const { result } = renderHook(() => useFileUpload(), { wrapper: createWrapper() })
    const file = new File(['x'], 'x.jpg')

    const uploadPromise = result.current.mutateAsync({ file, path: 'service-orders/1/x.jpg' })

    await waitFor(() => expect(result.current.isPending).toBe(true))

    resolveUpload({})
    await uploadPromise
    await waitFor(() => expect(result.current.isPending).toBe(false))
  })

  it('surfaces an error and does not call getDownloadURL when uploadBytes rejects', async () => {
    mockedRef.mockReturnValue({} as never)
    mockedUploadBytes.mockRejectedValue(new Error('network error'))

    const { result } = renderHook(() => useFileUpload(), { wrapper: createWrapper() })
    const file = new File(['x'], 'x.jpg')

    await expect(
      result.current.mutateAsync({ file, path: 'service-orders/1/x.jpg' }),
    ).rejects.toThrow('network error')

    expect(mockedGetDownloadURL).not.toHaveBeenCalled()
    await waitFor(() => expect(result.current.isError).toBe(true))
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/hooks/useFileUpload.test.ts`
Expected: FAIL — `src/hooks/useFileUpload.ts` doesn't exist yet.

- [ ] **Step 3: Implement the hook**

Create `src/hooks/useFileUpload.ts`:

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

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/hooks/useFileUpload.test.ts`
Expected: PASS, all 3 tests.

- [ ] **Step 5: Run the full suite, build, and lint**

Run: `npm test -- --run`
Expected: PASS, all files.

Run: `npm run build`
Expected: PASS.

Run: `npm run lint`
Expected: PASS, 0 warnings.

- [ ] **Step 6: Commit**

```bash
git add src/hooks/useFileUpload.ts src/hooks/useFileUpload.test.ts
git commit -m "feat: add useFileUpload hook for direct Firebase Storage uploads"
```

---

### Task 2: Wire real uploads into the New Service Order form

**Files:**
- Modify: `src/pages/Centro/ServiceOrders/Nova/index.tsx`
- Modify: `src/pages/Centro/ServiceOrders/Nova/index.test.tsx`

**Interfaces:**
- Consumes: `useFileUpload()` from `@/hooks/useFileUpload` (Task 1).
- Produces: nothing consumed by later tasks — this task is independent of Task 3.

- [ ] **Step 1: Write the failing tests**

In `src/pages/Centro/ServiceOrders/Nova/index.test.tsx`, replace the top of the file (imports through the `server` construction) with:

```tsx
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, afterAll } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Routes, Route } from 'react-router'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import { uploadBytes, getDownloadURL } from 'firebase/storage'
import NewServiceOrderPage from './index'
import { useAuth } from '@/hooks/auth'
import { serviceOrdersHandlers } from '@/mocks/handlers/serviceOrders'
import { serviceOrdersFixture, resetServiceOrdersFixture } from '@/mocks/data/serviceOrders'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null }, storage: {} }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/hooks/auth')
vi.mock('firebase/storage', () => ({
  ref: vi.fn(),
  uploadBytes: vi.fn(),
  getDownloadURL: vi.fn(),
}))

const mockedUseAuth = vi.mocked(useAuth)
const mockedUploadBytes = vi.mocked(uploadBytes)
const mockedGetDownloadURL = vi.mocked(getDownloadURL)

const UPLOADED_URL = 'https://firebasestorage.googleapis.com/mock-upload.jpg'

const LOCAL_BRANCH = {
  id: 'branch-1',
  documentation_center_id: 'center-1',
  name: 'Unidade Matriz',
}

const server = setupServer(
  http.get('*/users/:firebaseId/branches', () => HttpResponse.json([LOCAL_BRANCH])),
  ...serviceOrdersHandlers,
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
beforeEach(() => {
  mockedUploadBytes.mockReset()
  mockedGetDownloadURL.mockReset()
  mockedUploadBytes.mockResolvedValue({} as never)
  mockedGetDownloadURL.mockResolvedValue(UPLOADED_URL)
})
afterEach(() => {
  server.resetHandlers()
  resetServiceOrdersFixture()
})
afterAll(() => server.close())
```

(`renderPage`/`makeFile` below this stay unchanged.)

Then, within `describe('NewServiceOrderPage', ...)`, update the final test's assertion:

```tsx
  it('creates the service order and returns to the list', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await user.type(screen.getByLabelText('Nome do Ortodontista'), 'Dra. Ana Souza')
    await user.type(screen.getByLabelText('Email do Ortodontista'), 'ana.souza@clinica.com.br')
    await user.type(screen.getByLabelText('Ordem de Serviço / Número / Registro'), 'OS-09999')
    await user.click(screen.getByRole('radio', { name: 'Orto-cirúrgico' }))
    await user.upload(
      screen.getByLabelText('Envio do escaneamento do arco superior'),
      makeFile('superior.stl'),
    )
    await user.upload(
      screen.getByLabelText('Envio do escaneamento do arco inferior'),
      makeFile('inferior.stl'),
    )
    await user.upload(
      screen.getByLabelText('Envio telerradiografia de perfil'),
      makeFile('perfil.jpg'),
    )

    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('lista de ordens')).toBeInTheDocument()

    const created = serviceOrdersFixture.find((os) => os.number === 'OS-09999')
    expect(created).toBeDefined()
    expect(created?.orthodontistName).toBe('Dra. Ana Souza')
    expect(created?.planningOpinion).toBe('orto_cirurgico')
    expect(created?.branchName).toBe(LOCAL_BRANCH.name)
    expect(created?.documentationCenterName).toBe('OrtoDoc Imagem')
    expect(created?.files.upperArchScan).toBe(UPLOADED_URL)
  })
```

Add a new test after it, proving an upload failure blocks OS creation entirely:

```tsx
  it('shows an error message and does not create the service order when a file upload fails', async () => {
    const user = userEvent.setup()
    mockedUploadBytes.mockRejectedValueOnce(new Error('network error'))
    renderPage(LOCAL_BRANCH.id)

    await user.type(screen.getByLabelText('Nome do Ortodontista'), 'Dra. Ana Souza')
    await user.type(screen.getByLabelText('Email do Ortodontista'), 'ana.souza@clinica.com.br')
    await user.type(screen.getByLabelText('Ordem de Serviço / Número / Registro'), 'OS-08888')
    await user.upload(
      screen.getByLabelText('Envio do escaneamento do arco superior'),
      makeFile('superior.stl'),
    )
    await user.upload(
      screen.getByLabelText('Envio do escaneamento do arco inferior'),
      makeFile('inferior.stl'),
    )
    await user.upload(
      screen.getByLabelText('Envio telerradiografia de perfil'),
      makeFile('perfil.jpg'),
    )

    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(
      await screen.findByText('Não foi possível enviar os arquivos. Tente novamente.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('lista de ordens')).not.toBeInTheDocument()
    expect(serviceOrdersFixture.find((os) => os.number === 'OS-08888')).toBeUndefined()
  })
```

The other three pre-existing tests (`'shows a validation error...'`, `'does not claim the branch has no credits...'`, `'shows a distinct error message...'`) are unaffected and need no changes — none of them reach a successful submit.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/pages/Centro/ServiceOrders/Nova/index.test.tsx`
Expected: FAIL — the page still uses `values.upperArchScan[0].name` directly with no upload step, so `created?.files.upperArchScan` is `'superior.stl'`, not the mocked download URL; the new failure test finds no error message at all since nothing calls `uploadBytes` yet.

- [ ] **Step 3: Wire the uploads into the page**

Replace the contents of `src/pages/Centro/ServiceOrders/Nova/index.tsx`:

```tsx
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useAuth } from '@/hooks/auth'
import { branchHooks } from '@/shared/api/Branches'
import { serviceOrderHooks } from '@/shared/api/ServiceOrders'
import { useFileUpload } from '@/hooks/useFileUpload'
import Button from '@/components/Button'
import Input from '@/components/Form/Input'

const newServiceOrderSchema = z.object({
  orthodontistName: z.string().min(1, 'Informe o nome do ortodontista.'),
  orthodontistEmail: z
    .string()
    .min(1, 'Informe o e-mail do ortodontista.')
    .email('E-mail inválido.'),
  number: z.string().min(1, 'Informe o número da ordem de serviço.'),
  planningOpinion: z.enum(['ortodontico', 'orto_cirurgico', 'ortopedico']),
  upperArchScan: z
    .instanceof(FileList)
    .refine((files) => files.length > 0, 'Envie o escaneamento do arco superior.'),
  lowerArchScan: z
    .instanceof(FileList)
    .refine((files) => files.length > 0, 'Envie o escaneamento do arco inferior.'),
  cephalometric: z
    .instanceof(FileList)
    .refine((files) => files.length > 0, 'Envie a telerradiografia de perfil.'),
})

type NewServiceOrderFormValues = z.infer<typeof newServiceOrderSchema>

export default function NewServiceOrderPage() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const branchId = searchParams.get('branchId') ?? ''

  const {
    data: branches,
    isLoading: isLoadingBranches,
    isError: isBranchesError,
  } = branchHooks.useList(user?.uid ? { firebaseId: user.uid } : undefined)
  const branch = branches?.find((b) => b.id === branchId)
  const hasCredits = (branch?.creditBalance ?? 0) > 0

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<NewServiceOrderFormValues>({
    resolver: zodResolver(newServiceOrderSchema),
    defaultValues: { planningOpinion: 'ortodontico' },
  })
  const upperArchUpload = useFileUpload()
  const lowerArchUpload = useFileUpload()
  const teleRxUpload = useFileUpload()
  const { mutate, isPending: isCreating } = serviceOrderHooks.useCreate()
  const [uploadError, setUploadError] = useState(false)

  const isSubmitting =
    isCreating || upperArchUpload.isPending || lowerArchUpload.isPending || teleRxUpload.isPending

  async function onSubmit(values: NewServiceOrderFormValues) {
    setUploadError(false)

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

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
          Assistente Automático - Perfil centro de documentação
        </h1>
        <p className="text-sm text-gray-600 dark:text-gray-400">{branch?.name}</p>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Para cada nova solicitação será consumido 1 crédito.
        </p>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="flex flex-col gap-6 rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800"
      >
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          Nova Solicitação
        </h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Nome do Ortodontista"
            {...register('orthodontistName')}
            error={errors.orthodontistName?.message}
          />
          <Input
            label="Email do Ortodontista"
            type="email"
            {...register('orthodontistEmail')}
            error={errors.orthodontistEmail?.message}
          />
        </div>

        <Input
          label="Ordem de Serviço / Número / Registro"
          {...register('number')}
          error={errors.number?.message}
        />

        {/* Deliberately NOT registered with React Hook Form / Zod: only "Permanente"
            is selectable today, so `dentition` is hardcoded in onSubmit. When "Mista"
            and "Decídua" ship, register this field with RHF and add it to the Zod
            schema instead of hardcoding the value in the submit payload. */}
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-gray-700 dark:text-gray-300">
            Dentição
          </legend>
          <div className="flex flex-wrap gap-4 text-sm text-gray-700 dark:text-gray-300">
            <label className="flex items-center gap-2">
              <input type="radio" name="dentition" value="permanente" defaultChecked />
              Permanente
            </label>
            <label className="flex items-center gap-2 text-gray-400 dark:text-gray-500">
              <input type="radio" name="dentition" value="mista" disabled />
              Mista <span className="text-xs">(Em Breve)</span>
            </label>
            <label className="flex items-center gap-2 text-gray-400 dark:text-gray-500">
              <input type="radio" name="dentition" value="decidua" disabled />
              Decídua <span className="text-xs">(Em Breve)</span>
            </label>
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-gray-700 dark:text-gray-300">
            Selecione a opção de opinião de planejamento desejada
            <span className="ml-1 text-xs text-gray-500 dark:text-gray-400">
              (apenas pacientes na dentição permanente completa)
            </span>
          </legend>
          <div className="flex flex-wrap gap-4 text-sm text-gray-700 dark:text-gray-300">
            <label className="flex items-center gap-2">
              <input type="radio" value="ortodontico" {...register('planningOpinion')} />
              Ortodôntico
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" value="orto_cirurgico" {...register('planningOpinion')} />
              Orto-cirúrgico
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" value="ortopedico" {...register('planningOpinion')} />
              Ortopédico
            </label>
          </div>
        </fieldset>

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

        {isBranchesError && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Não foi possível carregar os dados da filial.
          </p>
        )}
        {/* Only claim "no credits" once the branch list has actually resolved —
            `branches` is undefined on first render, which would otherwise show a
            false zero-balance error during the loading window. */}
        {!isBranchesError && !isLoadingBranches && !hasCredits && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Sem créditos disponíveis nesta filial.
          </p>
        )}
        {uploadError && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Não foi possível enviar os arquivos. Tente novamente.
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button type="submit" disabled={!hasCredits || isBranchesError} isLoading={isSubmitting}>
            {isSubmitting ? 'Enviando...' : 'Enviar'}
          </Button>
        </div>
      </form>
    </div>
  )
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/pages/Centro/ServiceOrders/Nova/index.test.tsx`
Expected: PASS, all 5 tests.

- [ ] **Step 5: Run the full suite, build, and lint**

Run: `npm test -- --run`
Expected: PASS, all files.

Run: `npm run build`
Expected: PASS.

Run: `npm run lint`
Expected: PASS, 0 warnings.

- [ ] **Step 6: Commit**

```bash
git add src/pages/Centro/ServiceOrders/Nova/index.tsx src/pages/Centro/ServiceOrders/Nova/index.test.tsx
git commit -m "feat: upload exam files to Firebase Storage before creating a Service Order"
```

---

### Task 3: OS Detail page — files as real links

**Files:**
- Modify: `src/pages/ServiceOrders/Detail/index.tsx`
- Modify: `src/pages/ServiceOrders/Detail/index.test.tsx`

**Interfaces:**
- Consumes: nothing new — `os.files.upperArchScan`/`lowerArchScan`/`cephalometric` already exist on `ServiceOrder` (unchanged type, still `string`). This page only renders whatever value is already there; it has no dependency on Task 1 or Task 2 and can be done independently.
- Produces: nothing consumed by later tasks.

- [ ] **Step 1: Write the failing test**

In `src/pages/ServiceOrders/Detail/index.test.tsx`, replace the `'renders the read-only request data for any role'` test's file-related assertion:

```tsx
  it('renders the read-only request data for any role', async () => {
    mockRole('documentation_center')
    const target = serviceOrdersFixture[0]
    renderDetail(target.id)

    await waitFor(() =>
      expect(screen.getByText(target.orthodontistName, { exact: false })).toBeInTheDocument(),
    )
    expect(screen.getByRole('link', { name: '📎 Arco superior' })).toHaveAttribute(
      'href',
      target.files.upperArchScan,
    )
    expect(screen.getByRole('link', { name: '📎 Arco inferior' })).toHaveAttribute(
      'href',
      target.files.lowerArchScan,
    )
    expect(screen.getByRole('link', { name: '📎 Telerradiografia' })).toHaveAttribute(
      'href',
      target.files.cephalometric,
    )
  })
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/pages/ServiceOrders/Detail/index.test.tsx`
Expected: FAIL — the page currently renders these as plain `<span>📎 {value}</span>` text, not links.

- [ ] **Step 3: Update the file display**

In `src/pages/ServiceOrders/Detail/index.tsx`, replace:

```tsx
        <div className="mt-4 flex flex-wrap gap-2 text-sm text-gray-600 dark:text-gray-400">
          <span>📎 {os.files.upperArchScan}</span>
          <span>📎 {os.files.lowerArchScan}</span>
          <span>📎 {os.files.cephalometric}</span>
        </div>
```

with:

```tsx
        <div className="mt-4 flex flex-wrap gap-4 text-sm">
          <a
            href={os.files.upperArchScan}
            target="_blank"
            rel="noreferrer"
            className="text-sky-600 hover:underline dark:text-sky-400"
          >
            📎 Arco superior
          </a>
          <a
            href={os.files.lowerArchScan}
            target="_blank"
            rel="noreferrer"
            className="text-sky-600 hover:underline dark:text-sky-400"
          >
            📎 Arco inferior
          </a>
          <a
            href={os.files.cephalometric}
            target="_blank"
            rel="noreferrer"
            className="text-sky-600 hover:underline dark:text-sky-400"
          >
            📎 Telerradiografia
          </a>
        </div>
```

(Distinct labels per file, rather than a generic "Ver arquivo" repeated three times — three identically-labeled links in a row would be ambiguous for screen readers and impossible to target individually in tests.)

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/pages/ServiceOrders/Detail/index.test.tsx`
Expected: PASS, all 12 tests.

- [ ] **Step 5: Run the full suite, build, and lint**

Run: `npm test -- --run`
Expected: PASS, all files.

Run: `npm run build`
Expected: PASS.

Run: `npm run lint`
Expected: PASS, 0 warnings.

- [ ] **Step 6: Commit**

```bash
git add src/pages/ServiceOrders/Detail/index.tsx src/pages/ServiceOrders/Detail/index.test.tsx
git commit -m "feat: render Service Order exam files as links instead of plain text"
```
