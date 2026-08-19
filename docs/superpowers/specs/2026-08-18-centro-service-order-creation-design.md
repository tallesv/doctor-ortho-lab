# Centro Service Order Creation (real backend) — Design

## Context

Sub-project 4 ("Service Orders integration") was split into four slices when it was first scoped: 4a (real read-only viewing, shipped 2026-08-18), 4b (the Orthodontist's own "New Service Order" page — doesn't exist yet), 4c (Centro's "mark answered" action), and 4d (retire or fix Centro's now-dead-end mocked "Nova" creation page, blocked at the time on a missing orthodontist email→firebase_id lookup endpoint).

That blocker no longer applies the way it was assumed to: the real `POST` endpoint accepts the orthodontist's **email** directly at the root of the request body and resolves the orthodontist server-side — no separate lookup call is needed from the frontend at all. Confirmed real request shape, with the field-selection rules below:

```json
{
  "orthodontist_firebase_id": "ry2WxYd634htiP0Y8GJMqejw7dA2",
  "service_order": {
    "order_number": "OS-2026-011",
    "patient_name": "Maria Silva",
    "age": 14,
    "dentition": "mixed",
    "opinion": "ortho_surgical",
    "upper_arch": "https://firebasestorage.googleapis.com/v0/b/doctor-ortho/o/arco-sup.jpg",
    "lower_arch": "https://firebasestorage.googleapis.com/v0/b/doctor-ortho/o/arco-inf.jpg",
    "profile_teleradiography": "https://firebasestorage.googleapis.com/v0/b/doctor-ortho/o/telerx.jpg"
  }
}
```

- `orthodontist_firebase_id` (root) is sent when the **orthodontist** creates their own OS — their own signed-in `user.uid`. This path belongs to sub-project 4b, which has no UI yet — **out of scope here**.
- `email` (root) is sent instead when the **Documentation Center** creates the OS — the orthodontist's email as typed into the existing Centro form. **This is the path this spec covers.**
- `age` (inside `service_order`) is only ever sent on the orthodontist's own creation path (4b). Centro's creation never sends it.
- `patient_name` (inside `service_order`) is required by the backend on every order regardless of who creates it, but this app's LGPD stance is that no real patient name is ever collected or shown anywhere in the UI. For Centro's creation, `patient_name` is populated with the value of the existing "Nome do Ortodontista" field instead of a real patient name — confirmed as the intended behavior, not a workaround to fix later.

This spec covers only Centro's creation path: wiring the existing `src/pages/Centro/ServiceOrders/Nova/index.tsx` form (currently posting to the mocked `serviceOrderHooks`) to the real endpoint. This effectively resolves 4d — the page keeps working (not retired), against real data.

## A. New creation hook

`src/shared/api/RealServiceOrders/index.ts` already exports `realServiceOrdersByBranchHooks` and `realServiceOrdersByUserHooks`, both built on the shared `createResourceHooks` factory. That factory's generated `useCreate` always wraps the entire body under one `paramKey` (`{ service_order: {...} }`) — it has no mechanism for a sibling root-level field like `email`. Rather than extend the shared factory for a shape only this one screen needs, a new bespoke hook is added to the same file, matching the precedent already set by `useFileUpload`/`useSendReportMutation` elsewhere in this codebase (hand-rolled `useMutation` for shapes that don't fit the generic factory):

```ts
interface CreateServiceOrderByEmailInput {
  branchId: string
  orthodontistEmail: string
  orderNumber: string
  // Sent as `service_order.patient_name` on the wire. This app never
  // collects or displays a real patient name (LGPD) — Centro's creation
  // flow sends the orthodontist's own name here instead, satisfying the
  // backend's non-null field without ever handling real patient data.
  patientName: string
  dentition: RealDentition
  opinion: RealPlanningOpinion
  upperArch: string
  lowerArch: string
  profileTeleradiography: string
}

export function useCreateServiceOrderByEmail() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ branchId, orthodontistEmail, ...rest }: CreateServiceOrderByEmailInput) => {
      const body = {
        email: orthodontistEmail,
        service_order: keysToSnakeCase(rest),
      }
      const data = await api<unknown>(`/branches/${branchId}/service_orders`, {
        method: 'POST',
        body: JSON.stringify(body),
      })
      return keysToCamelCase<RealServiceOrder>(data)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: realServiceOrdersByBranchHooks.keys.all })
      toast.success('Cadastro de ordem de serviço realizado com sucesso.')
    },
    onError: () => {
      toast.error('Não foi possível cadastrar ordem de serviço.')
    },
  })
}
```

`realServiceOrdersByBranchHooks.keys.all` is `['service_orders']` — identical to `realServiceOrdersByUserHooks.keys.all`, since both share the same `resource` string (only their list `collectionPath` differs). Invalidating through either clears both cached list variants, so a Centro-created order is immediately visible on Centro's own list (and, incidentally, in a future Orto list read for the same orthodontist) without needing a second invalidation call.

`CreateServiceOrderByEmailInput` is exported from `@/@types` alongside the other `RealServiceOrder*` types, following the existing `CreateBranchInput`/`CreateServiceOrderInput` naming convention.

## B. Nova page changes

`src/pages/Centro/ServiceOrders/Nova/index.tsx` swaps `serviceOrderHooks.useCreate()` for `useCreateServiceOrderByEmail()`. No new form fields — every value the real request needs already exists on the form:

| Real field | Source |
|---|---|
| `email` (root) | existing "Email do Ortodontista" input (`values.orthodontistEmail`) |
| `service_order.order_number` | existing "Ordem de Serviço / Número / Registro" input (`values.number`) |
| `service_order.patient_name` | existing "Nome do Ortodontista" input (`values.orthodontistName`) — see the LGPD note in section A |
| `service_order.dentition` | hardcoded `'permanent'` — only "Permanente" is selectable today (same as the current hardcoded `'permanente'`) |
| `service_order.opinion` | the planning-opinion radios, whose underlying values change from the current Portuguese enum (`ortodontico`/`orto_cirurgico`/`ortopedico`) to the real English one (`orthodontic`/`ortho_surgical`/`orthopedic`) — same displayed Portuguese labels, no translation step needed at submit time |
| `service_order.upper_arch` / `lower_arch` / `profile_teleradiography` | the already-real Firebase Storage URLs returned by the existing `useFileUpload` calls — unchanged upload logic |

`service_order.age` is never sent on this path.

The Zod schema's `planningOpinion` field changes from `z.enum(['ortodontico', 'orto_cirurgico', 'ortopedico'])` to `z.enum(['orthodontic', 'ortho_surgical', 'orthopedic'])`, with the default value and the three radio `value=` attributes updated to match — labels stay Portuguese, only the wire value changes.

`branchName`/`documentationCenterName` are no longer sent (the real backend derives branch identity from the `:branchId` in the URL) — those fields drop out of the mutation payload entirely; `branch?.name` stays in use for the page header display and `hasCredits`, unaffected.

The credits check/UI is unchanged — it was always a decorative, client-only check (`branch?.creditBalance` is a stub constant with no backend-backed deduction; nothing in the current code actually deducts it), so nothing here needs to change to keep that behavior identical.

## C. Testing

`Nova/index.test.tsx` gets a real MSW handler for `POST /branches/:branchId/service_orders`, asserting the exact request body: root-level `email` matching the typed orthodontist email, `service_order.patient_name` matching the typed orthodontist name (not a literal patient name), no `age` key present, `dentition: 'permanent'`, and the three file URL fields matching the mocked `getDownloadURL` results. The existing credits/branch-error/upload-error tests carry over unchanged, since none of that logic changes.

## Non-goals

The Orthodontist's own creation page (sub-project 4b) — a new page that doesn't exist yet, deferred as its own future brainstorm. No changes to Admin, the mocked `serviceOrderHooks`/`src/mocks/**` domain, or any of 4a's viewing code (`RealServiceOrders` list hooks, `RealDetail` page). No changes to the credit system beyond what's described above (still purely decorative).
