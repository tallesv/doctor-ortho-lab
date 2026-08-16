# Branches Backend Integration — Design

## Context

The real Rails backend for the "Módulo Centro de Documentação" (Branches + Service Orders) is now live and reachable locally, confirmed against both a written API doc and a Postman collection (`DoctorOrtho.postman_collection.json`, "Doc Center" folder). This is the first of four sub-projects that make up full backend integration for this app — the other three (Role Resolution, Firebase Storage direct upload, Service Orders integration) are each their own future spec/plan/implementation cycle. This spec covers only Branches.

**Why Branches first, and what stays out of scope:** the backend's real `user_type` field currently doesn't persist reliably (a known backend-side bug), so the app keeps using its existing temporary role mock (`documentation_center`, gated behind `VITE_USE_MOCKS`) rather than attempting real role resolution now — that's Sub-project 1, blocked until the backend fix lands. Because MSW's mock worker passes any *unhandled* request straight through to the real network (`onUnhandledRequest: 'bypass'`), Branches can be integrated for real, right now, by simply no longer registering its mock handlers — while Service Orders' handlers stay registered and mocked, and the role mock (gated on the same `VITE_USE_MOCKS` flag) keeps working unchanged. No new environment flags are needed.

The backend has no credit-tracking concept for Branches at all (confirmed against both the doc and the Postman collection — `Branch` is just `{ id, documentation_center_id, name, created_at, updated_at }`). Per an earlier product decision, the credits UI stays as a frontend-only, decorative feature — not removed, not backed by anything real.

## A. Shared plumbing (`createResourceHooks`)

Three structural mismatches between the mock era and the real API, solved once in the shared factory rather than per-domain, since Sub-project 4 (Service Orders) will hit the identical three problems:

1. **snake_case ↔ camelCase.** The real API returns `documentation_center_id`, `created_at`, etc. The factory gains a generic deep-transform: snake_case → camelCase on every response, camelCase → snake_case on every request body.
2. **Rails-wrapped params.** `POST`/`PUT` bodies must be wrapped under the resource's singular key — confirmed via the Postman collection's saved request bodies: `{"branch":{"name":"Filial Pinheiros"}}`, not a flat `{"name": "..."}`. The factory gains a `paramKey` option (e.g. `paramKey: 'branch'`) applied to `useCreate`/`useUpdate` request bodies only — never to list/get responses.
3. **Shallow nesting.** List and create live under a parent resource (`/users/:firebaseId/branches`), while get/update/delete are flat (`/branches/:id`) — confirmed identically for Service Orders (`/branches/:branchId/service_orders` vs `/service_orders/:id`), matching the doc's own description ("shallow nesting, igual às agendas"). The factory's `resource: string` parameter (today just interpolated into every path) becomes two independently-specifiable path builders: one for list/create, one for get/update/delete.

## B. `Branch` type changes

```ts
export interface Branch {
  id: string
  documentationCenterId: string
  name: string
  createdAt: string
  // Client-side-only stubs — the real API returns neither field. Kept on
  // the type (rather than removed) so Service Orders' still-mocked pages,
  // which read both, keep compiling and working unchanged until Sub-project
  // 4 resolves them for real.
  documentationCenterName: string
  creditBalance: number
}

export interface CreateBranchInput {
  name: string
}
```

- `city`/`state` are dropped entirely — the real backend never accepts or returns them.
- `id` and `documentationCenterId` normalize from the API's numeric IDs (`3`, `4`) to strings at the fetch boundary (`String(raw.id)`), keeping every existing string-based `id` usage elsewhere (`useParams`, `Link` hrefs, `ServiceOrder.branchId`) unchanged.
- `documentationCenterName`/`creditBalance` are populated at the fetch boundary with fixed constants — `''` and `100` respectively (not sent to or read from the API) — clearly commented as pending Sub-project 4. `100` is chosen so the existing "insufficient credits" UI on the still-mocked Service Orders pages stays in its normal (non-blocking) state rather than looking broken by default.

## C. Page changes

- `src/pages/Centro/Branches/index.tsx`: drop the "Cidade" and "Estado" table columns — only "Nome" remains.
- `src/pages/Centro/Branches/NewBranchModal.tsx`: drop the Cidade/Estado form fields and their Zod validation rules — only "Nome da filial" remains, matching `CreateBranchInput`.

## D. Mocks & config

- Remove `branchesHandlers` from `src/mocks/handlers/index.ts`'s registered array. Delete `src/mocks/handlers/branches.ts` and `src/mocks/data/branches.ts` — dead code once nothing references them. `serviceOrdersHandlers` stays registered and untouched.
- Update `.env.example`'s `VITE_API_BASE_URL` default from the previously-guessed `http://localhost:3000/api` to the confirmed real value, `http://localhost:3001` (no `/api` prefix) — the old value was a placeholder from before any real backend existed.

## Testing

This domain already has real test coverage against the mock handlers: `src/pages/Centro/Branches/index.test.tsx`, `NewBranchModal.test.tsx`, and the Branches-shaped checks inside `src/shared/api/createResourceHooks.test.tsx`. These get rewritten to exercise the new factory behavior (wrapped params, snake↔camel transform, shallow-nesting paths) using a real HTTP mock at the `fetch` layer (not MSW, since MSW's route handlers are being removed for this domain) — matching the pattern already established in `src/client/api.test.ts`, which mocks `global.fetch` directly rather than using MSW. Page-level tests (`Branches/index.test.tsx`, `NewBranchModal.test.tsx`) continue to exercise the full stack through `branchHooks`, with `fetch` mocked to return the real API's actual response shapes (snake_case, wrapped where relevant) so the transform logic is genuinely exercised end-to-end, not bypassed.

## Non-goals

Role resolution (Sub-project 1) — stays on the existing mock. Firebase Storage upload (Sub-project 3) — unrelated to Branches. Service Orders integration (Sub-project 4) — `documentationCenterName`/`creditBalance`'s real resolution, and everything else about that domain, is out of scope here. No new environment flags. No changes to `ProtectedRoute`, `GuestRoute`, or any auth/role logic.
