# OS Creation Now Provisions a Real Patient — Design

## Context

Centro's New Service Order form (`src/pages/Centro/ServiceOrders/Nova/index.tsx`) already collects `patientName` and `age`, sent as plain fields on the created `ServiceOrder` (Module Overview's "Patient data" item in `CLAUDE.md`) — a real Patient record was never created anywhere. Confirmed by Talles: the real `ServiceOrder` backend model has a `patient_id` column, and the main Doctor Ortho product (a sibling frontend at `../doctor-ortho`, same Rails backend) already has a working "create a patient for a user" flow to model this on — `POST /users/:firebaseId/patients` with a flat (unwrapped) body `{ name, age, gender }`, owned by whichever user's firebase id is in the path. That reference implementation lives in `doctor-ortho`'s `src/pages/Questionary/index.tsx` + `components/PatientDataForm.tsx` and `src/shared/api/Patients/`.

Also confirmed while researching that reference: `doctor-ortho`'s admin-only `/all-reports` page (`GET /reports`, no scoping) shows every report from every patient in the system — a separate, later sub-project (in the `doctor-ortho` repo, out of scope here) will add a properly-scoped "reports for this user's patients" page there.

This sub-project covers only `doctor-ortho-lab`: on OS creation, either link an existing patient (owned by the selected orthodontist) or create a new one, and send its id as `patient_id` on `POST /branches/:branchId/service_orders`.

## A. Data layer

New type, added to `src/@types/RealServiceOrder.ts` (or a new sibling file re-exported the same way `RealServiceOrder.ts` types are) — `RealPatient`:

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

New folder `src/shared/api/Patients/`. Both hooks are bespoke `useQuery`/`useMutation` calls (not `createResourceHooks`) because the real endpoint's body/response is flat and unwrapped — `createResourceHooks`'s camelCase transform is only available bundled with its `paramKey`-wrapping behavior, which doctor-ortho's real endpoint doesn't use. Same reasoning already documented for `useCreateBranchServiceOrder`.

`usePatientsQuery.ts`:
```ts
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

`useCreatePatientMutation.ts` — silent (no toast), matching `useFileUpload`'s precedent for a mutation used as one step inside a larger page-level flow that owns its own success/error messaging:
```ts
export interface CreatePatientInput {
  firebaseId: string
  name: string
  age: number
  gender: string
}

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

`src/@types/RealServiceOrder.ts` changes:
- `RealServiceOrder` gains `patientId: string` (the backend now always sets it; read-only here, not displayed anywhere yet — OS Detail changes are explicitly out of scope).
- `CreateBranchServiceOrderInput` gains `patientId: string` (required — every OS now resolves to a patient one way or another before submitting).

## B. `SearchSelect` gets a `disabled` prop

`src/components/Form/SearchSelect.tsx` currently only disables via `isLoading` (also swapping the placeholder to "Carregando..."). Add a separate `disabled?: boolean` prop that disables the input and suppresses opening the dropdown, without touching the placeholder — the caller decides what placeholder text fits its own disabled reason (here: "Selecione um ortodontista primeiro"). Internally: `disabled={isLoading || disabled}` on the `<input>`, and `handleFocus`/`onClick` become no-ops when `disabled` is true.

## C. New Service Order form

`src/pages/Centro/ServiceOrders/Nova/index.tsx`:

**New RHF fields**: `patientMode: 'existing' | 'new'` (default `'existing'`), `patient: RealPatient | undefined` (existing-mode selection), `patientGender: 'Masculino' | 'Feminino' | undefined` (new-mode only). `patientName` and `age` are unchanged/reused for the new-mode inputs.

**Zod schema**: stays one flat `z.object(...)` (not a discriminated union — keeps `register`/`errors` simple under React Hook Form) with a `.superRefine` enforcing, based on `patientMode`:
- `'existing'`: `patient` must be set (`'Selecione um paciente.'`).
- `'new'`: `patientName` non-empty, `age` a valid 0–129 integer, `patientGender` set (`'Selecione o sexo do paciente.'`) — the same messages/rules `patientName`/`age` already have today, just moved into the refine since they're now conditionally required.

**Data fetching**: `usePatientsQuery(watchedOrthodontist?.firebaseId)` — `undefined` (query disabled) until an orthodontist is picked.

**UI**, replacing today's plain Nome do Paciente / Idade do Paciente block:
- A "Paciente" `SearchSelect<RealPatient>` (existing-mode), options from `usePatientsQuery`, `disabled={!watchedOrthodontist}` with placeholder "Selecione um ortodontista primeiro" in that state, else the normal search placeholder; `isLoading` wired to the query's loading state. Label shows `${patient.name} (${patient.age} anos)`. An inline error under it ("Não foi possível carregar a lista de pacientes.") when the query errors — this does **not** block submit (see below), since "create new" is always still available.
- A link/button toggling `patientMode`: "+ Cadastrar novo paciente" (existing → new) / "Selecionar paciente existente" (new → existing). Toggling either direction clears the fields belonging to the mode being left (`patient` when leaving existing; `patientName`, `age`, `patientGender` when leaving new) — mirrors doctor-ortho's own `handleAddNewPatient` reset-on-toggle behavior, so switching back later never shows stale data from the other mode.
- New-mode fields: `Input` "Nome do Paciente" and `Input` "Idade do Paciente" (both already exist, just moved under this conditional), plus a new Sexo radio group (`Masculino`/`Feminino`), styled like the existing Dentição/opinion `fieldset`s.
- A `useEffect` watching the `orthodontist` field: when it changes, reset `patient` to `undefined` (a selection made under a different orthodontist must not silently carry over).

**Submit (`onSubmit`)**, resolving `patientId` before the existing file-upload block:
```ts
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
```
This runs sequentially before the existing `Promise.all` file-upload block (not in parallel with it) — simpler error handling, and negligible latency next to 3–6 file uploads. A new `patientError` state renders "Não foi possível cadastrar o paciente. Tente novamente." (mirrors the existing `uploadError` message/pattern) and is reset to `false` at the top of `onSubmit`, same as `uploadError` today.

The final `mutate(...)` call gains `patientId`, and uses `resolvedPatientName`/`resolvedAge` instead of `values.patientName`/`values.age` directly (so an existing-patient selection's own name/age — not stale form fields — end up on the OS record).

`isSubmitting` gains `|| createPatient.isPending`. `canSubmit` is unaffected by `isPatientsError` (see above — patients-list failure never blocks submission, only affects the existing-mode search).

## Testing

- `useCreatePatientMutation` gets its own test file, mirroring `useUsersMutation.test.tsx`'s `renderHook` pattern: posts to the right URL with a flat snake_case body, resolves with the camelCased patient.
- `usePatientsQuery` is exercised through `NewServiceOrderPage`'s tests only (mirrors `useOrthodontistsQuery` having no standalone test).
- `SearchSelect.test.tsx`: new tests for the `disabled` prop — input is disabled, clicking/focusing does not open the dropdown.
- `NewServiceOrderPage` test additions: patient search-select disabled until an orthodontist is picked; selecting a different orthodontist clears an already-picked patient; submitting with an existing patient sends its id as `patient_id` and skips the create-patient request entirely; toggling to new-patient mode requires name/age/gender and, on submit, calls `POST /users/:firebaseId/patients` then sends the returned id as `patient_id`; a failed patient-creation call shows the new inline error and does not call the OS-creation endpoint; a failed patients-list fetch shows its inline error but leaves submit enabled.

## Non-goals

- No changes to OS Detail (`RealServiceOrder/RealDetail`) — it keeps showing `patientName`/`age` exactly as today; no patient-link UI added.
- No changes to the `doctor-ortho` repo — the scoped "reports for this user's patients" page there is a separate, later sub-project.
- No editing or deleting patients from this app — `doctor-ortho` already owns that (`/patients`, `PatientsList`).
- No patient de-duplication beyond what the search-select already offers by letting the user pick an existing one — no fuzzy name-matching or merge logic.
