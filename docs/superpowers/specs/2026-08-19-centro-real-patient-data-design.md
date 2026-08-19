# Centro Creation: Real Orthodontist ID + Real Patient Data — Design

## Context

Two corrections to Centro's real Service Order creation flow (`src/pages/Centro/ServiceOrders/Nova/index.tsx`, backed by `src/shared/api/RealServiceOrders/index.ts`), which shipped across two earlier sub-projects this session:

1. **Orthodontist identification.** The create request's root field is `orthodontist_firebase_id`, not `email`. Its value is the real `firebaseId` of the orthodontist selected via the search-select (already present on the `RealUser` object that component returns) — the backend never needs to resolve an email to an id for this flow.
2. **Patient data.** `service_order.patient_name` and `service_order.age` become real, collected patient data instead of the current LGPD-driven stand-in (the selected orthodontist's own name, and no age at all). This is a deliberate reversal of this project's earlier "patient names never flow through the system" stance, confirmed explicitly. The reversal also extends to the read side: `RealServiceOrder`'s `patientName`/`age` — already present on every API response since sub-project 4a, previously fetched but never rendered — now get displayed on the OS Detail page.

## A. Request shape

New confirmed shape for Centro's creation:

```json
{
  "orthodontist_firebase_id": "ry2WxYd634htiP0Y8GJMqejw7dA2",
  "service_order": {
    "order_number": "OS-2026-011",
    "patient_name": "Maria Silva",
    "age": 14,
    "dentition": "permanent",
    "opinion": "orthodontic",
    "upper_arch": "https://...",
    "lower_arch": "https://...",
    "profile_teleradiography": "https://..."
  }
}
```

`email` is dropped entirely — not sent alongside the firebase id, replaced by it.

## B. Hook and type rename

`useCreateServiceOrderByEmail` (in `src/shared/api/RealServiceOrders/index.ts`) becomes `useCreateBranchServiceOrder` — "by email" is no longer accurate, and the new name reflects what actually distinguishes it (posts to the branch-scoped `POST /branches/:branchId/service_orders`), leaving room for a differently-scoped creation hook if sub-project 4b (the Orthodontist's own creation page, still not started) needs one later — that future hook would use the logged-in user's own `firebaseId` rather than a selected one, and would likely target a different collection path.

`CreateServiceOrderByEmailInput` (in `src/@types/RealServiceOrder.ts`) becomes `CreateBranchServiceOrderInput`:

```ts
export interface CreateBranchServiceOrderInput {
  branchId: string
  orthodontistFirebaseId: string
  orderNumber: string
  patientName: string
  age: number
  dentition: RealDentition
  opinion: RealPlanningOpinion
  upperArch: string
  lowerArch: string
  profileTeleradiography: string
}
```

`patientName`'s field-level comment (currently explaining the LGPD stand-in) is deleted — it's real data now, no special-casing needed.

The mutation body-building changes from wrapping `email` at the root to wrapping `orthodontist_firebase_id`:

```ts
const body = {
  orthodontist_firebase_id: orthodontistFirebaseId,
  service_order: keysToSnakeCase(rest),
}
```

The existing 404/422 → "orthodontist not found" detection (`error instanceof ApiError && [404, 422].includes(error.status)`) is unchanged in logic — still a defensive check for the list going stale between page load and submit — but the message it drives changes from "Ortodontista não encontrado para este e-mail." to "Ortodontista não encontrado." (no email is part of the request to reference anymore).

## C. Nova page: two new fields

Placed immediately after the orthodontist search-select (patient identification belongs together with who's submitting it, ahead of the OS number/dentition/opinion/files):

- **Nome do Paciente** — required text input, same `Input` component/styling as the existing "Ordem de Serviço" field.
- **Idade do Paciente** — required number input, validated as an integer between 0 and 129 (matching the backend's own documented constraint on this field).

Zod schema additions:

```ts
patientName: z.string().min(1, 'Informe o nome do paciente.'),
age: z.coerce
  .number({ message: 'Informe a idade do paciente.' })
  .int('A idade deve ser um número inteiro.')
  .min(0, 'A idade deve estar entre 0 e 129.')
  .max(129, 'A idade deve estar entre 0 e 129.'),
```

`onSubmit` reads `values.patientName`/`values.age` directly (no derivation from the selected orthodontist anymore) and `values.orthodontist.firebaseId` for the root field.

## D. RealDetail page: show the real data

`src/pages/ServiceOrders/RealDetail/index.tsx`'s "Dados da requisição" section gains two entries — Nome do Paciente and Idade — alongside the existing Dentição/Opinião/Status grid. Shown for both viewers of this component (Centro and Orto); Admin's separate, untouched `ServiceOrderDetailPage` is unaffected. `RealServiceOrder`'s `patientName`/`age` field comments (currently "intentionally never rendered anywhere in the UI (LGPD)") are rewritten to reflect that this is now real, displayed patient data — LGPD compliance for it becomes a backend/access-control concern (who can reach this page at all — already gated by role and, for orthodontists, by the existing ownership check), not a frontend never-render rule.

## E. Documentation

- CLAUDE.md's Module Overview item 5 ("LGPD: patient names never flow through the system...") is rewritten — patient names and ages now do flow through the system for real orders, gated by the existing role/ownership access controls on the Detail page.
- The "Status post-4a" paragraph's sentence about `patient_name` being "populated with the selected orthodontist's real name... not a real patient name — no patient name is ever collected or shown anywhere in this app (LGPD)" is replaced with an accurate description of the new flow (real patient name + age, collected on Centro's form, shown on the Detail page).

## Non-goals

No changes to Admin's mocked flow, list pages (Centro's/Orto's Service Orders tables stay as they are — no patient columns), the orthodontist search-select itself, or sub-project 4b/4c (still not started). No changes to file upload, dentition, or planning-opinion logic.
