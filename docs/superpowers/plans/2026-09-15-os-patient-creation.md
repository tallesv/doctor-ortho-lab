# OS Creation Provisions a Real Patient — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When a Documentation Center submits a new Service Order, resolve a real `patient_id` (by picking an existing patient or creating one) and send it to the backend alongside the existing OS fields.

**Architecture:** New `Patients` API domain (`GET /users/:firebaseId/patients`, `POST /users/:firebaseId/patients`) mirrors the already-working pattern in the sibling `doctor-ortho` repo. The New Service Order form gains a "Paciente" section that defaults to a `SearchSelect` of the selected orthodontist's existing patients, with a toggle to switch to inline new-patient fields (name, age, plus a new required Sexo field). On submit, an existing selection is used directly; a new patient is created first (sequentially, before the file uploads), and either way the resulting id is sent as `patient_id` on `POST /branches/:branchId/service_orders`.

**Tech Stack:** React + TypeScript, React Hook Form + Zod, TanStack Query, Vitest + Testing Library + MSW.

**Spec:** `docs/superpowers/specs/2026-09-15-os-patient-creation-design.md`

## Global Constraints

- New API calls go through the existing `api<T>()` wrapper (`src/client/api.ts`) — no new HTTP client.
- Request/response bodies for the new endpoints are **flat and unwrapped** (no `patient: {...}` key) — confirmed against doctor-ortho's real, working implementation. Do not wrap them.
- `usePatientsQuery`/`useCreatePatientMutation` are bespoke hooks (raw `useQuery`/`useMutation`), not `createResourceHooks` — that factory's camelCase transform is only available bundled with body-wrapping, which these endpoints don't use.
- `useCreatePatientMutation` has **no toast** — it's one step inside a larger page-level flow that owns its own success/error messaging (same precedent as `useFileUpload`).
- All new user-facing strings are Brazilian Portuguese, matching the rest of this form.
- Every task ends with `npm run lint` and `npm run build` passing, and the relevant test file(s) green, before committing.

---

### Task 1: `RealPatient` type and `patient_id` linkage on `RealServiceOrder`

**Files:**
- Create: `src/@types/RealPatient.ts`
- Modify: `src/@types/index.ts`
- Modify: `src/@types/RealServiceOrder.ts`

**Interfaces:**
- Produces: `RealPatient { id: string; name: string; gender: string; age: number; userId: string; createdAt: string; updatedAt: string }`, exported from `@/@types`.
- Produces: `RealServiceOrder.patientId: string` and `CreateBranchServiceOrderInput.patientId: string` (both required — every OS now resolves to a patient before submitting).

This task is a pure type change with no runtime behavior — verified by the existing test suite and `tsc` still passing, not a new test file.

- [ ] **Step 1: Create the `RealPatient` type**

Create `src/@types/RealPatient.ts`:

```ts
export interface RealPatient {
  id: string
  name: string
  gender: string
  age: number
  userId: string
  createdAt: string
  updatedAt: string
}
```

- [ ] **Step 2: Export it from the `@types` barrel**

In `src/@types/index.ts`, add this line (anywhere among the other `export type` lines — after the `RealUser` line is fine):

```ts
export type { RealPatient } from './RealPatient'
```

- [ ] **Step 3: Add `patientId` to `RealServiceOrder` and `CreateBranchServiceOrderInput`**

In `src/@types/RealServiceOrder.ts`, add `patientId: string` as a new field on `RealServiceOrder` (anywhere in the interface — right after `patientName`/`age` reads naturally) and on `CreateBranchServiceOrderInput` (right after `orderNumber` reads naturally, before `patientName`):

```ts
export interface RealServiceOrder {
  id: string
  branchId: string
  orthodontistId: string
  orderNumber: string
  status: RealServiceOrderStatus
  requestDate: string
  responseDate: string | null
  patientId: string
  // Real patient data, collected on Centro's creation form and shown on
  // the OS Detail page (RealServiceOrderDetailPage) — access is gated by
  // that page's existing role/ownership checks, not by omitting the data
  // from the UI. `age` is nullable because older records, or orders created
  // through a different path (e.g. the not-yet-built Orthodontist
  // self-creation flow, sub-project 4b), may not have it set.
  patientName: string
  age: number | null
  dentition: RealDentition
  opinion: RealPlanningOpinion
  upperArch: string | null
  lowerArch: string | null
  profileTeleradiography: string | null
  reportUrl: string | null // Alternativa do Plano de Tratamento
  reportSummaryUrl: string | null // Relatório do Sumário
  image1: string | null
  image2: string | null
  image3: string | null
  createdAt: string
  updatedAt: string
  branch: RealServiceOrderBranch
  orthodontist: RealServiceOrderOrthodontist
}

export interface CreateBranchServiceOrderInput {
  branchId: string
  orthodontistFirebaseId: string
  orderNumber: string
  patientId: string
  patientName: string
  age: number
  dentition: RealDentition
  opinion: RealPlanningOpinion
  upperArch: string
  lowerArch: string
  profileTeleradiography: string
  // Optional: collected on the New Service Order form itself now (moved
  // from the OS Detail page's admin-only post-creation upload flow).
  image1?: string
  image2?: string
  image3?: string
}
```

(Only the new `patientId` lines are additions — everything else in these two interfaces is unchanged; shown in full so the diff is unambiguous.)

- [ ] **Step 4: Verify the build still passes**

Run: `npm run build`
Expected: fails with a TypeScript error — `useCreateBranchServiceOrder`'s only real caller, `src/pages/Centro/ServiceOrders/Nova/index.tsx`, doesn't pass `patientId` yet. This is expected; Task 5 fixes it. Confirm the error is specifically about the missing `patientId` property and nothing else.

- [ ] **Step 5: Commit**

```bash
git add src/@types/RealPatient.ts src/@types/index.ts src/@types/RealServiceOrder.ts
git commit -m "feat: add RealPatient type and patient_id to RealServiceOrder"
```

---

### Task 2: `usePatientsQuery`

**Files:**
- Create: `src/shared/api/Patients/usePatientsQuery.ts`

**Interfaces:**
- Consumes: `api<T>(path, options?)` from `@/client/api`; `keysToCamelCase<T>(data)` from `@/shared/api/caseTransform`; `RealPatient` from `@/@types`.
- Produces: `usePatientsQuery(firebaseId: string | undefined)` — a TanStack Query hook returning `RealPatient[]`, disabled while `firebaseId` is falsy.

No standalone test file for this task — it's a thin fetch wrapper, matching this codebase's existing precedent for `useOrthodontistsQuery` (also untested standalone). It's exercised through `NewServiceOrderPage`'s tests in Task 5. Verify this task by a manual type-check only.

- [ ] **Step 1: Write the hook**

Create `src/shared/api/Patients/usePatientsQuery.ts`:

```ts
import { useQuery } from '@tanstack/react-query'
import { api } from '@/client/api'
import { keysToCamelCase } from '@/shared/api/caseTransform'
import type { RealPatient } from '@/@types'

// Mirrors doctor-ortho's own `usePatientsQuery` (a sibling frontend against
// the same Rails backend) — patients are scoped to (owned by) a user, keyed
// by their Firebase id, same as branches/service orders elsewhere here.
export function usePatientsQuery(firebaseId: string | undefined) {
  return useQuery({
    queryKey: ['patients', firebaseId],
    queryFn: async () => {
      const data = await api<unknown>(`/users/${firebaseId}/patients`)
      return keysToCamelCase<RealPatient[]>(data)
    },
    enabled: Boolean(firebaseId),
  })
}
```

- [ ] **Step 2: Verify it type-checks**

Run: `npx tsc -b --noEmit`
Expected: no new errors from this file (the pre-existing `patientId` error from Task 1 is still expected and unrelated).

- [ ] **Step 3: Commit**

```bash
git add src/shared/api/Patients/usePatientsQuery.ts
git commit -m "feat: add usePatientsQuery hook"
```

---

### Task 3: `useCreatePatientMutation`

**Files:**
- Create: `src/shared/api/Patients/useCreatePatientMutation.ts`
- Create: `src/shared/api/Patients/useCreatePatientMutation.test.tsx`

**Interfaces:**
- Consumes: `api<T>()`, `keysToCamelCase<T>()`, `keysToSnakeCase()` from `@/shared/api/caseTransform`; `RealPatient` from `@/@types`.
- Produces: `useCreatePatientMutation()` — a TanStack Mutation hook. `mutate`/`mutateAsync` take `CreatePatientInput { firebaseId: string; name: string; age: number; gender: string }` and resolve to `RealPatient`. No toast, no cache invalidation (nothing in this app caches `['patients', firebaseId]` yet except the query this write should logically update — left alone deliberately since the New Service Order page navigates away immediately on success, so a stale cache doesn't matter in practice).

- [ ] **Step 1: Write the failing test**

Create `src/shared/api/Patients/useCreatePatientMutation.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useCreatePatientMutation } from './useCreatePatientMutation'
import { api } from '@/client/api'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/client/api')

const mockedApi = vi.mocked(api)

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
  return Wrapper
}

describe('useCreatePatientMutation', () => {
  beforeEach(() => {
    mockedApi.mockReset()
  })

  it('posts a flat, snake_case body to /users/:firebaseId/patients', async () => {
    mockedApi.mockResolvedValue({
      id: 501,
      name: 'Maria Silva',
      gender: 'Feminino',
      age: 14,
      user_id: 1,
      created_at: '2026-09-15T00:00:00.000Z',
      updated_at: '2026-09-15T00:00:00.000Z',
    })
    const Wrapper = createWrapper()

    const { result } = renderHook(() => useCreatePatientMutation(), { wrapper: Wrapper })

    result.current.mutate({
      firebaseId: 'firebase_ortho_1',
      name: 'Maria Silva',
      age: 14,
      gender: 'Feminino',
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(mockedApi).toHaveBeenCalledWith('/users/firebase_ortho_1/patients', {
      method: 'POST',
      body: JSON.stringify({ name: 'Maria Silva', age: 14, gender: 'Feminino' }),
    })
  })

  it('resolves with the created patient, camelCased', async () => {
    mockedApi.mockResolvedValue({
      id: 501,
      name: 'Maria Silva',
      gender: 'Feminino',
      age: 14,
      user_id: 1,
      created_at: '2026-09-15T00:00:00.000Z',
      updated_at: '2026-09-15T00:00:00.000Z',
    })
    const Wrapper = createWrapper()

    const { result } = renderHook(() => useCreatePatientMutation(), { wrapper: Wrapper })

    result.current.mutate({
      firebaseId: 'firebase_ortho_1',
      name: 'Maria Silva',
      age: 14,
      gender: 'Feminino',
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data).toEqual({
      id: '501',
      name: 'Maria Silva',
      gender: 'Feminino',
      age: 14,
      userId: '1',
      createdAt: '2026-09-15T00:00:00.000Z',
      updatedAt: '2026-09-15T00:00:00.000Z',
    })
  })

  it('rejects when the request fails, without a toast', async () => {
    mockedApi.mockRejectedValue(new Error('failed'))
    const Wrapper = createWrapper()

    const { result } = renderHook(() => useCreatePatientMutation(), { wrapper: Wrapper })

    result.current.mutate({
      firebaseId: 'firebase_ortho_1',
      name: 'Maria Silva',
      age: 14,
      gender: 'Feminino',
    })

    await waitFor(() => expect(result.current.isError).toBe(true))
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/shared/api/Patients/useCreatePatientMutation.test.tsx`
Expected: FAIL — `Failed to resolve import "./useCreatePatientMutation"` (the file doesn't exist yet).

- [ ] **Step 3: Write the hook**

Create `src/shared/api/Patients/useCreatePatientMutation.ts`:

```ts
import { useMutation } from '@tanstack/react-query'
import { api } from '@/client/api'
import { keysToCamelCase, keysToSnakeCase } from '@/shared/api/caseTransform'
import type { RealPatient } from '@/@types'

export interface CreatePatientInput {
  firebaseId: string
  name: string
  age: number
  gender: string
}

// Silent — no toast, no cache invalidation. This is one step inside the New
// Service Order form's larger submit flow, which owns its own success/error
// messaging (same precedent as useFileUpload).
export function useCreatePatientMutation() {
  return useMutation({
    mutationFn: async ({ firebaseId, name, age, gender }: CreatePatientInput) => {
      const data = await api<unknown>(`/users/${firebaseId}/patients`, {
        method: 'POST',
        body: JSON.stringify(keysToSnakeCase({ name, age, gender })),
      })
      return keysToCamelCase<RealPatient>(data)
    },
  })
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/shared/api/Patients/useCreatePatientMutation.test.tsx`
Expected: PASS (3 tests).

- [ ] **Step 5: Lint, build, commit**

```bash
npm run lint
npm run build
git add src/shared/api/Patients/useCreatePatientMutation.ts src/shared/api/Patients/useCreatePatientMutation.test.tsx
git commit -m "feat: add useCreatePatientMutation hook"
```

(`npm run build` still fails with the same pre-existing `patientId` error from Task 1 — expected until Task 5.)

---

### Task 4: `SearchSelect` gets a `disabled` prop

**Files:**
- Modify: `src/components/Form/SearchSelect.tsx`
- Modify: `src/components/Form/SearchSelect.test.tsx`

**Interfaces:**
- Produces: new optional prop `disabled?: boolean` on `SearchSelect<T>`. When `true`: the input is disabled (independent of `isLoading`) and clicking/focusing it does not open the dropdown. Does not change the placeholder — the caller passes whatever placeholder fits its own disabled reason.

- [ ] **Step 1: Write the failing tests**

In `src/components/Form/SearchSelect.test.tsx`, add these two tests inside the existing `describe('SearchSelect', ...)` block (anywhere after the existing `isLoading` test reads naturally):

```tsx
  it('disables the input when disabled is true, independent of isLoading', () => {
    renderSelect({ disabled: true })

    expect(screen.getByLabelText('Ortodontista')).toBeDisabled()
  })

  it('does not open the dropdown on click or focus when disabled', async () => {
    const user = userEvent.setup()
    renderSelect({ disabled: true })

    await user.click(screen.getByLabelText('Ortodontista'))

    expect(screen.queryByText('Dra. Ana Souza (ana.souza@clinica.com.br)')).not.toBeInTheDocument()
  })
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/components/Form/SearchSelect.test.tsx`
Expected: the first new test fails (`toBeDisabled()` — the input isn't disabled, since `disabled` isn't a recognized prop yet); the second may pass or fail depending on how the unrecognized prop is handled — either way, run it now to have a documented baseline before the fix.

- [ ] **Step 3: Implement the `disabled` prop**

In `src/components/Form/SearchSelect.tsx`, add `disabled?: boolean` to `SearchSelectProps<T>` and destructure it:

```ts
interface SearchSelectProps<T> {
  label: string
  options: T[]
  getOptionKey: (option: T) => string
  getOptionLabel: (option: T) => string
  getOptionSearchText: (option: T) => string
  value: T | null
  onChange: (option: T) => void
  error?: string
  placeholder?: string
  isLoading?: boolean
  disabled?: boolean
}
```

```ts
export default function SearchSelect<T>({
  label,
  options,
  getOptionKey,
  getOptionLabel,
  getOptionSearchText,
  value,
  onChange,
  error,
  placeholder,
  isLoading,
  disabled,
}: SearchSelectProps<T>) {
```

Then update `handleFocus` and the `onClick` handler to no-op when disabled, and the `<input>`'s `disabled` attribute to combine both flags:

```ts
  function handleFocus() {
    if (isLoading || disabled) return
    setIsOpen(true)
    setQuery('')
  }
```

```tsx
        disabled={isLoading || disabled}
        value={displayValue}
        placeholder={isLoading ? 'Carregando...' : placeholder}
        onChange={(event) => {
          setQuery(event.target.value)
          setIsOpen(true)
        }}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onClick={() => {
          if (isLoading || disabled) return
          if (!isOpen) {
            setIsOpen(true)
            setQuery('')
          }
        }}
```

(Only `handleFocus`'s new guard clause, the `onClick` handler's new guard clause, and `disabled={isLoading || disabled}` — already there as `disabled={isLoading}` — are changes; everything else in the component is unchanged.)

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/components/Form/SearchSelect.test.tsx`
Expected: PASS (all tests, including the two new ones).

- [ ] **Step 5: Lint, build, commit**

```bash
npm run lint
npm run build
git add src/components/Form/SearchSelect.tsx src/components/Form/SearchSelect.test.tsx
git commit -m "feat: add disabled prop to SearchSelect"
```

(`npm run build` still fails with the same pre-existing `patientId` error — expected until Task 5.)

---

### Task 5: Patient selection/creation in the New Service Order form

**Files:**
- Modify: `src/pages/Centro/ServiceOrders/Nova/index.tsx`
- Modify: `src/pages/Centro/ServiceOrders/Nova/index.test.tsx`

**Interfaces:**
- Consumes: `usePatientsQuery` (Task 2), `useCreatePatientMutation`/`CreatePatientInput` (Task 3), `SearchSelect`'s new `disabled` prop (Task 4), `RealPatient` (Task 1), `CreateBranchServiceOrderInput.patientId` (Task 1).
- Produces: the completed New Service Order form — no other task depends on this one's internals.

This is the largest task since the schema, UI, and submit logic are too coupled to review or ship independently (a schema-only or UI-only slice wouldn't compile against a consistent `onSubmit`, and isn't separately shippable). It's broken into three staged commits so a reviewer can still see it as three logical chunks.

#### Stage A — Schema and validation

- [ ] **Step 1: Write failing validation tests**

In `src/pages/Centro/ServiceOrders/Nova/index.test.tsx`, the existing tests named `'shows a validation error when the patient name is missing'`, `'shows a validation error when the patient age is out of the valid range'`, and `'shows a validation error when the patient age is missing'` need to switch to new-patient mode first (the default is now "select existing", which requires a different message). Replace those three tests with:

```tsx
  it('shows a validation error when no patient is selected (existing mode, the default)', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('Selecione um paciente.')).toBeInTheDocument()
  })

  it('shows a validation error when the new patient name is missing', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await user.click(screen.getByRole('button', { name: '+ Cadastrar novo paciente' }))
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('Informe o nome do paciente.')).toBeInTheDocument()
  })

  it('shows a validation error when the new patient age is out of the valid range', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await user.click(screen.getByRole('button', { name: '+ Cadastrar novo paciente' }))
    await user.type(screen.getByLabelText('Idade do Paciente'), '200')
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('A idade deve estar entre 0 e 129.')).toBeInTheDocument()
  })

  it('shows a validation error when the new patient age is missing', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await user.click(screen.getByRole('button', { name: '+ Cadastrar novo paciente' }))
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('Informe a idade do paciente.')).toBeInTheDocument()
  })

  it('shows a validation error when the new patient gender is missing', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await user.click(screen.getByRole('button', { name: '+ Cadastrar novo paciente' }))
    await user.type(screen.getByLabelText('Nome do Paciente'), 'Maria Silva')
    await user.type(screen.getByLabelText('Idade do Paciente'), '14')
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('Selecione o sexo do paciente.')).toBeInTheDocument()
  })
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/pages/Centro/ServiceOrders/Nova/index.test.tsx -t "validation error"`
Expected: FAIL — `+ Cadastrar novo paciente` button doesn't exist yet, and the default-mode "Selecione um paciente." message doesn't exist yet.

- [ ] **Step 3: Implement the schema change**

In `src/pages/Centro/ServiceOrders/Nova/index.tsx`, add the import and replace the schema:

```ts
import type { RealUser, RealPatient } from '@/@types'
```

```ts
const newServiceOrderSchema = z
  .object({
    orthodontist: z.custom<RealUser>(
      (val) => val !== null && val !== undefined,
      'Selecione um ortodontista.',
    ),
    patientMode: z.enum(['existing', 'new']),
    patient: z.custom<RealPatient>().optional(),
    patientName: z.string().trim().optional(),
    age: z
      .number({ invalid_type_error: 'Informe a idade do paciente.' })
      .int('A idade deve ser um número inteiro.')
      .min(0, 'A idade deve estar entre 0 e 129.')
      .max(129, 'A idade deve estar entre 0 e 129.')
      .optional(),
    patientGender: z.enum(['Masculino', 'Feminino']).optional(),
    number: z.string().min(1, 'Informe o número da ordem de serviço.'),
    planningOpinion: z.enum(['orthodontic', 'ortho_surgical', 'orthopedic']),
    upperArchScan: z.instanceof(File, { message: 'Envie o escaneamento do arco superior.' }),
    lowerArchScan: z.instanceof(File, { message: 'Envie o escaneamento do arco inferior.' }),
    cephalometric: z.instanceof(File, { message: 'Envie a telerradiografia de perfil.' }),
    image1: z.instanceof(File).optional(),
    image2: z.instanceof(File).optional(),
    image3: z.instanceof(File).optional(),
  })
  .superRefine((values, ctx) => {
    if (values.patientMode === 'existing') {
      if (!values.patient) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['patient'],
          message: 'Selecione um paciente.',
        })
      }
      return
    }

    if (!values.patientName || values.patientName.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['patientName'],
        message: 'Informe o nome do paciente.',
      })
    }
    if (values.age === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['age'],
        message: 'Informe a idade do paciente.',
      })
    }
    if (!values.patientGender) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['patientGender'],
        message: 'Selecione o sexo do paciente.',
      })
    }
  })
```

Update the `useForm` call's `defaultValues` to also default the new mode field:

```ts
  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<NewServiceOrderFormValues>({
    resolver: zodResolver(newServiceOrderSchema),
    defaultValues: { planningOpinion: 'orthodontic', patientMode: 'existing' },
  })
```

(`watch` and `setValue` are new additions to the destructure — needed by Stage B below.)

- [ ] **Step 4: Add the minimal UI to make the toggle button and Sexo field exist**

This step only adds enough JSX for Stage A's tests to pass — the full search-select wiring is Stage B. Replace the existing Nome do Paciente / Idade do Paciente `<div className="grid gap-4 sm:grid-cols-2">...</div>` block with:

```tsx
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Paciente</span>
            <button
              type="button"
              onClick={handleTogglePatientMode}
              className="cursor-pointer text-sm font-medium text-sky-600 hover:underline dark:text-sky-400"
            >
              {watchedPatientMode === 'existing'
                ? '+ Cadastrar novo paciente'
                : 'Selecionar paciente existente'}
            </button>
          </div>

          {watchedPatientMode === 'new' && (
            <div className="flex flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Nome do Paciente"
                  {...register('patientName')}
                  error={errors.patientName?.message}
                />
                <Input
                  label="Idade do Paciente"
                  type="number"
                  min={0}
                  max={129}
                  {...register('age', { valueAsNumber: true })}
                  error={errors.age?.message}
                />
              </div>
              <fieldset className="flex flex-col gap-2">
                <legend className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  Sexo
                </legend>
                <div className="flex flex-wrap gap-4 text-sm text-gray-700 dark:text-gray-300">
                  <label className="flex items-center gap-2">
                    <input type="radio" value="Masculino" {...register('patientGender')} />
                    Masculino
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="radio" value="Feminino" {...register('patientGender')} />
                    Feminino
                  </label>
                </div>
                {errors.patientGender?.message && (
                  <p className="text-xs text-red-500">{errors.patientGender.message}</p>
                )}
              </fieldset>
            </div>
          )}
        </div>
```

Add `watchedPatientMode` and `handleTogglePatientMode` above the `return` statement, right after the existing `orthodontistNotFound`/`isSubmitting`/`canSubmit` declarations:

```ts
  const watchedPatientMode = watch('patientMode')

  function handleTogglePatientMode() {
    if (watchedPatientMode === 'existing') {
      setValue('patient', undefined)
      setValue('patientMode', 'new')
    } else {
      setValue('patientName', undefined)
      setValue('age', undefined)
      setValue('patientGender', undefined)
      setValue('patientMode', 'existing')
    }
  }
```

Note: `values.patientName`/`values.age` in `onSubmit`'s current body still reference the old always-required fields — leave `onSubmit` untouched for now (it will not type-check yet; that's expected and fixed in Stage C). Stage A's tests only exercise validation, which runs before `onSubmit`'s body ever executes, so the type error doesn't block these tests from passing at runtime — but do **not** run `npm run build` at the end of this stage, only the test file.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run src/pages/Centro/ServiceOrders/Nova/index.test.tsx -t "validation error"`
Expected: PASS (all 5 validation tests: the new default/"Selecione um paciente." one, plus the 4 new-mode ones).

- [ ] **Step 6: Commit**

```bash
git add src/pages/Centro/ServiceOrders/Nova/index.tsx src/pages/Centro/ServiceOrders/Nova/index.test.tsx
git commit -m "feat: add patient mode toggle and validation to New Service Order form"
```

(Do not run `npm run build` yet — `onSubmit` isn't fixed until Stage C, and the full test file isn't green yet either, since `fillRequiredFields` hasn't been updated. Both are expected at this point.)

#### Stage B — Existing-patient search-select

- [ ] **Step 1: Add the patients-list mock handler and write failing tests**

In `src/pages/Centro/ServiceOrders/Nova/index.test.tsx`, add a `RAW_PATIENTS` fixture near `RAW_USERS`:

```ts
const RAW_PATIENTS = [
  {
    id: 501,
    name: 'Paciente Existente',
    gender: 'Feminino',
    age: 10,
    user_id: 1,
    created_at: '2026-08-01T00:00:00.000Z',
    updated_at: '2026-08-01T00:00:00.000Z',
  },
]
```

Add a default handler to the `setupServer(...)` list (alongside the existing `branches` and `users` handlers):

```ts
const server = setupServer(
  http.get('*/users/:firebaseId/branches', () => HttpResponse.json([LOCAL_BRANCH])),
  // GET /users is wrapped in a summary envelope, not a bare array.
  http.get('*/users', () =>
    HttpResponse.json({
      total_users: RAW_USERS.length,
      users_with_credit: RAW_USERS.length,
      users: RAW_USERS,
    }),
  ),
  http.get('*/users/:firebaseId/patients', () => HttpResponse.json(RAW_PATIENTS)),
)
```

Add these tests after the existing "only lists orthodontists..." test:

```tsx
  it('disables the Paciente search-select until an orthodontist is selected', () => {
    renderPage(LOCAL_BRANCH.id)

    expect(screen.getByLabelText('Paciente')).toBeDisabled()
  })

  it('enables the Paciente search-select once an orthodontist is selected, listing their patients', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await waitFor(() => expect(screen.getByLabelText('Paciente')).not.toBeDisabled())

    await user.click(screen.getByLabelText('Paciente'))
    expect(await screen.findByText('Paciente Existente (10 anos)')).toBeInTheDocument()
  })

  it('clears the selected patient when the orthodontist changes', async () => {
    const user = userEvent.setup()
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await waitFor(() => expect(screen.getByLabelText('Paciente')).not.toBeDisabled())
    await user.click(screen.getByLabelText('Paciente'))
    await user.click(await screen.findByText('Paciente Existente (10 anos)'))
    expect(screen.getByLabelText('Paciente')).toHaveValue('Paciente Existente (10 anos)')

    await user.click(screen.getByLabelText('Ortodontista'))
    await user.click(await screen.findByText('Dr. Bruno Lima (bruno.lima@clinica.com.br)'))

    expect(screen.getByLabelText('Paciente')).toHaveValue('')
  })

  it('shows an inline error but does not block submit when the patients list fails to load', async () => {
    const user = userEvent.setup()
    server.use(http.get('*/users/:firebaseId/patients', () => new HttpResponse(null, { status: 500 })))
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)

    expect(
      await screen.findByText('Não foi possível carregar a lista de pacientes.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeEnabled()
  })
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/pages/Centro/ServiceOrders/Nova/index.test.tsx -t "Paciente search-select|patient when the orthodontist changes|patients list fails"`
Expected: FAIL — there's no element labeled "Paciente" yet (Stage A only renders it once `patientMode === 'new'`, and even then it was Nome do Paciente, not a "Paciente" search-select).

- [ ] **Step 3: Implement the search-select and reset-on-change effect**

Add the import and the query call. In `src/pages/Centro/ServiceOrders/Nova/index.tsx`:

```ts
import { usePatientsQuery } from '@/shared/api/Patients/usePatientsQuery'
```

Right after the `useOrthodontistsQuery()` call:

```ts
  const watchedOrthodontist = watch('orthodontist')

  const {
    data: patients,
    isLoading: isLoadingPatients,
    isError: isPatientsError,
  } = usePatientsQuery(watchedOrthodontist?.firebaseId)

  useEffect(() => {
    setValue('patient', undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the orthodontist identity should trigger this, not setValue's identity
  }, [watchedOrthodontist])
```

Add the `useEffect` import at the top of the file:

```ts
import { useState, useEffect } from 'react'
```

Replace the `{watchedPatientMode === 'new' && (...)}` block's sibling — i.e. add the existing-mode branch alongside it, so the full "Paciente" block (from Stage A) becomes:

```tsx
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Paciente</span>
            <button
              type="button"
              onClick={handleTogglePatientMode}
              className="cursor-pointer text-sm font-medium text-sky-600 hover:underline dark:text-sky-400"
            >
              {watchedPatientMode === 'existing'
                ? '+ Cadastrar novo paciente'
                : 'Selecionar paciente existente'}
            </button>
          </div>

          {watchedPatientMode === 'existing' ? (
            <Controller
              name="patient"
              control={control}
              render={({ field }) => (
                <SearchSelect<RealPatient>
                  label="Paciente"
                  options={patients ?? []}
                  isLoading={isLoadingPatients}
                  disabled={!watchedOrthodontist}
                  placeholder={
                    !watchedOrthodontist ? 'Selecione um ortodontista primeiro' : undefined
                  }
                  getOptionKey={(p) => p.id}
                  getOptionLabel={(p) => `${p.name} (${p.age} anos)`}
                  getOptionSearchText={(p) => p.name}
                  value={field.value ?? null}
                  onChange={field.onChange}
                  error={errors.patient?.message}
                />
              )}
            />
          ) : (
            <div className="flex flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Nome do Paciente"
                  {...register('patientName')}
                  error={errors.patientName?.message}
                />
                <Input
                  label="Idade do Paciente"
                  type="number"
                  min={0}
                  max={129}
                  {...register('age', { valueAsNumber: true })}
                  error={errors.age?.message}
                />
              </div>
              <fieldset className="flex flex-col gap-2">
                <legend className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  Sexo
                </legend>
                <div className="flex flex-wrap gap-4 text-sm text-gray-700 dark:text-gray-300">
                  <label className="flex items-center gap-2">
                    <input type="radio" value="Masculino" {...register('patientGender')} />
                    Masculino
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="radio" value="Feminino" {...register('patientGender')} />
                    Feminino
                  </label>
                </div>
                {errors.patientGender?.message && (
                  <p className="text-xs text-red-500">{errors.patientGender.message}</p>
                )}
              </fieldset>
            </div>
          )}

          {isPatientsError && (
            <p className="text-sm text-red-600 dark:text-red-400">
              Não foi possível carregar a lista de pacientes.
            </p>
          )}
        </div>
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/pages/Centro/ServiceOrders/Nova/index.test.tsx -t "Paciente search-select|patient when the orthodontist changes|patients list fails"`
Expected: PASS (all 4 new tests).

- [ ] **Step 5: Commit**

```bash
git add src/pages/Centro/ServiceOrders/Nova/index.tsx src/pages/Centro/ServiceOrders/Nova/index.test.tsx
git commit -m "feat: add existing-patient search-select to New Service Order form"
```

(Still don't run `npm run build`/the full test file — `onSubmit` and `fillRequiredFields` are fixed in Stage C.)

#### Stage C — Submit flow: resolve and send `patient_id`

- [ ] **Step 1: Update `fillRequiredFields` and write failing submission tests**

In `src/pages/Centro/ServiceOrders/Nova/index.test.tsx`, add a default patient-creation handler to the `setupServer(...)` list (so `fillRequiredFields`'s default "create a new patient" path succeeds everywhere that doesn't explicitly override it):

```ts
const server = setupServer(
  http.get('*/users/:firebaseId/branches', () => HttpResponse.json([LOCAL_BRANCH])),
  // GET /users is wrapped in a summary envelope, not a bare array.
  http.get('*/users', () =>
    HttpResponse.json({
      total_users: RAW_USERS.length,
      users_with_credit: RAW_USERS.length,
      users: RAW_USERS,
    }),
  ),
  http.get('*/users/:firebaseId/patients', () => HttpResponse.json(RAW_PATIENTS)),
  http.post('*/users/:firebaseId/patients', () =>
    HttpResponse.json({
      id: 777,
      name: 'Maria Silva',
      gender: 'Feminino',
      age: 14,
      user_id: 1,
      created_at: '2026-08-18T10:00:00.000Z',
      updated_at: '2026-08-18T10:00:00.000Z',
    }),
  ),
)
```

Replace `fillRequiredFields` so it goes through the new-patient path (matching what it already typed in directly before this feature existed):

```ts
async function fillRequiredFields(user: ReturnType<typeof userEvent.setup>, orderNumber: string) {
  await selectOrthodontist(user)
  await user.click(screen.getByRole('button', { name: '+ Cadastrar novo paciente' }))
  await user.type(screen.getByLabelText('Nome do Paciente'), 'Maria Silva')
  await user.type(screen.getByLabelText('Idade do Paciente'), '14')
  await user.click(screen.getByRole('radio', { name: 'Feminino' }))
  await user.type(screen.getByLabelText('Ordem de Serviço / Número / Registro'), orderNumber)
  await user.upload(
    screen.getByLabelText('Envio do escaneamento do arco superior'),
    makeFile('superior.stl'),
  )
  await user.upload(
    screen.getByLabelText('Envio do escaneamento do arco inferior'),
    makeFile('inferior.stl'),
  )
  await user.upload(screen.getByLabelText('Envio telerradiografia de perfil'), makeFile('perfil.jpg'))
}
```

In the existing `'creates the service order with the real request shape and returns to the list'` test, add this assertion alongside the other `capturedBody!.service_order` checks:

```ts
    expect(capturedBody!.service_order!.patient_id).toBe('777')
```

Add these two new tests after it:

```tsx
  it('submits with an existing patient, skipping patient creation entirely', async () => {
    const user = userEvent.setup()
    let patientCreateCalled = false
    let capturedBody: { service_order?: Record<string, unknown> } | null = null
    server.use(
      http.post('*/users/:firebaseId/patients', () => {
        patientCreateCalled = true
        return HttpResponse.json({
          id: 999,
          name: 'Não deveria ser usado',
          gender: 'Masculino',
          age: 1,
          user_id: 1,
          created_at: '2026-08-18T10:00:00.000Z',
          updated_at: '2026-08-18T10:00:00.000Z',
        })
      }),
      http.post('*/branches/:branchId/service_orders', async ({ request }) => {
        capturedBody = (await request.json()) as typeof capturedBody
        return HttpResponse.json(rawServiceOrder())
      }),
    )
    renderPage(LOCAL_BRANCH.id)

    await selectOrthodontist(user)
    await waitFor(() => expect(screen.getByLabelText('Paciente')).not.toBeDisabled())
    await user.click(screen.getByLabelText('Paciente'))
    await user.click(await screen.findByText('Paciente Existente (10 anos)'))
    await user.type(screen.getByLabelText('Ordem de Serviço / Número / Registro'), 'OS-04444')
    await user.upload(
      screen.getByLabelText('Envio do escaneamento do arco superior'),
      makeFile('superior.stl'),
    )
    await user.upload(
      screen.getByLabelText('Envio do escaneamento do arco inferior'),
      makeFile('inferior.stl'),
    )
    await user.upload(screen.getByLabelText('Envio telerradiografia de perfil'), makeFile('perfil.jpg'))

    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText('lista de ordens')).toBeInTheDocument()
    expect(patientCreateCalled).toBe(false)
    expect(capturedBody!.service_order!.patient_id).toBe('501')
    expect(capturedBody!.service_order!.patient_name).toBe('Paciente Existente')
    expect(capturedBody!.service_order!.age).toBe(10)
  })

  it('shows an inline error and does not create the service order when patient creation fails', async () => {
    const user = userEvent.setup()
    let osCreateCalled = false
    server.use(
      http.post('*/users/:firebaseId/patients', () => new HttpResponse(null, { status: 500 })),
      http.post('*/branches/:branchId/service_orders', () => {
        osCreateCalled = true
        return HttpResponse.json(rawServiceOrder())
      }),
    )
    renderPage(LOCAL_BRANCH.id)

    await fillRequiredFields(user, 'OS-03333')
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(
      await screen.findByText('Não foi possível cadastrar o paciente. Tente novamente.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('lista de ordens')).not.toBeInTheDocument()
    expect(osCreateCalled).toBe(false)
  })
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/pages/Centro/ServiceOrders/Nova/index.test.tsx`
Expected: FAIL — `onSubmit` still references `values.patientName`/`values.age` unconditionally and never calls `useCreatePatientMutation`, so `patient_id` is never sent and the new patient-creation-failure path doesn't exist. Also expect the TypeScript build to be broken at this point (`values.patientName: string | undefined` passed where `string` is required) — that's expected and fixed in the next step.

- [ ] **Step 3: Implement the submit logic**

In `src/pages/Centro/ServiceOrders/Nova/index.tsx`, add the import:

```ts
import { useCreatePatientMutation } from '@/shared/api/Patients/useCreatePatientMutation'
```

Add the mutation hook and a `patientError` state, alongside the existing upload hooks and `uploadError`:

```ts
  const createPatient = useCreatePatientMutation()
  const { mutate, isPending: isCreating, error: createError } = useCreateBranchServiceOrder()
  const [uploadError, setUploadError] = useState(false)
  const [patientError, setPatientError] = useState(false)
```

Add `createPatient.isPending` to `isSubmitting`:

```ts
  const isSubmitting =
    isCreating ||
    createPatient.isPending ||
    upperArchUpload.isPending ||
    lowerArchUpload.isPending ||
    teleRxUpload.isPending ||
    image1Upload.isPending ||
    image2Upload.isPending ||
    image3Upload.isPending
```

Replace the start of `onSubmit` (everything before the existing `let upperArchScan: string` block) to resolve the patient first:

```ts
  async function onSubmit(values: NewServiceOrderFormValues) {
    setUploadError(false)
    setPatientError(false)

    let patientId: string
    let resolvedPatientName: string
    let resolvedAge: number

    if (values.patientMode === 'existing') {
      patientId = values.patient!.id
      resolvedPatientName = values.patient!.name
      resolvedAge = values.patient!.age
    } else {
      try {
        const patient = await createPatient.mutateAsync({
          firebaseId: values.orthodontist.firebaseId,
          name: values.patientName!,
          age: values.age!,
          gender: values.patientGender!,
        })
        patientId = patient.id
        resolvedPatientName = patient.name
        resolvedAge = patient.age
      } catch {
        setPatientError(true)
        return
      }
    }

    let upperArchScan: string
```

(The `let upperArchScan: string` line and everything below it through the end of the file uploads' `try`/`catch` block stays exactly as it is today — this replacement only adds the new block *before* it.)

Update the final `mutate(...)` call to use `patientId`/`resolvedPatientName`/`resolvedAge` instead of `values.patientName`/`values.age`:

```ts
    mutate(
      {
        branchId,
        orthodontistFirebaseId: values.orthodontist.firebaseId,
        orderNumber: values.number,
        patientId,
        patientName: resolvedPatientName,
        age: resolvedAge,
        dentition: 'permanent',
        opinion: values.planningOpinion,
        upperArch: upperArchScan,
        lowerArch: lowerArchScan,
        profileTeleradiography: cephalometric,
        image1,
        image2,
        image3,
      },
      { onSuccess: () => navigate(`/centro/ordens-de-servico?branchId=${branchId}`) },
    )
```

Finally, add the `patientError` message in the JSX, right next to the existing `uploadError` message:

```tsx
        {patientError && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Não foi possível cadastrar o paciente. Tente novamente.
          </p>
        )}
        {uploadError && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Não foi possível enviar os arquivos. Tente novamente.
          </p>
        )}
```

- [ ] **Step 4: Run the full test file to verify everything passes**

Run: `npx vitest run src/pages/Centro/ServiceOrders/Nova/index.test.tsx`
Expected: PASS — every test in the file, old and new.

- [ ] **Step 5: Lint, build, and run the full suite**

```bash
npm run lint
npm run build
npm test
```

Expected: all clean, all green — this is the first point since Task 1 where the whole repo type-checks and every test passes.

- [ ] **Step 6: Commit**

```bash
git add src/pages/Centro/ServiceOrders/Nova/index.tsx src/pages/Centro/ServiceOrders/Nova/index.test.tsx
git commit -m "feat: resolve and send patient_id when creating a service order"
```

---

## Post-plan note

Per the design spec's non-goals: OS Detail is untouched (still shows `patientName`/`age` as plain fields, no patient link), and the `doctor-ortho` repo's scoped reports-listing page is a separate, later sub-project with its own brainstorm.
