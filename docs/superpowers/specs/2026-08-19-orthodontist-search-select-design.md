# Orthodontist Search-Select (Centro's New Service Order) — Design

## Context

Centro's "New Service Order" page (`src/pages/Centro/ServiceOrders/Nova/index.tsx`) currently has two separate free-text fields — "Nome do Ortodontista" and "Email do Ortodontista" — validated only by Zod's basic string/email rules. A typo or a genuinely nonexistent email is only caught after submit, via the 404/422-specific inline error ("Ortodontista não encontrado para este e-mail.") added in the previous sub-project. This replaces that free-text pair with a single searchable select populated from the real `GET /users` endpoint, so Centro picks an existing orthodontist instead of typing and hoping.

Confirmed about `GET /users`: it returns every user in the system regardless of any query parameters — there is no server-side filter by `user_type`, email, or anything else. Each item in the response array has the same shape already confirmed for `GET /users/:firebaseId` during Role Resolution (`id`, `name`, `email`, `firebase_id`, `admin`, `user_type`, plus other fields irrelevant here). Filtering to orthodontists (`user_type: 'dentist'`) happens entirely client-side, after the full list comes back.

There's a pre-existing, unused `src/shared/api/Users/useUsersQuery.ts` (queries `GET /users?email=&cpf=`) and a `User` type in `src/@types/User.ts` — both dead code, and the type is already documented elsewhere in this project as not matching the real backend (speculative fields like `role`/`dateOfBirth`). Neither is touched here; this adds a new, independent module instead, matching the pattern already established for `RealServiceOrder` sitting alongside the old mocked `ServiceOrder` domain.

## A. Data layer

New file `src/@types/RealUser.ts`:

```ts
export interface RealUser {
  id: string
  name: string
  email: string
  firebaseId: string
  userType: string
}
```

New file `src/shared/api/Users/useOrthodontistsQuery.ts` (added to the existing `Users/` folder — it's the right domain, just a new, independent hook rather than a fix to the old one):

```ts
export function useOrthodontistsQuery() {
  return useQuery({
    queryKey: ['users'],
    queryFn: async () => {
      const data = await api<unknown>('/users')
      return keysToCamelCase<RealUser[]>(data)
    },
    select: (users) => users.filter((user) => user.userType === 'dentist'),
  })
}
```

No query params sent — confirmed none do anything server-side. `select` does the client-side `user_type === 'dentist'` filter, keeping the cached raw response (`queryKey: ['users']`) reusable if anything else in the app ever needs the unfiltered list, while every current caller only ever sees orthodontists.

## B. New reusable search-select component

New file `src/components/Form/SearchSelect.tsx`, modeled on the existing `Input` component's structure/styling (label, error message, Tailwind classes) but built around a text field + filtered dropdown instead of a plain `<input>`:

- Props: `label: string`, `options: T[]`, `getOptionLabel: (option: T) => string`, `getOptionSearchText: (option: T) => string`, `value: T | null`, `onChange: (option: T) => void`, `error?: string`, `placeholder?: string`, `isLoading?: boolean`.
- Internal state: a text query string (what's currently typed/displayed) and whether the dropdown is open.
- On focus: opens the dropdown showing all `options` (or the current text-filtered subset if the user has typed something).
- On typing: filters `options` where `getOptionSearchText(option)` includes the typed text (case-insensitive), reopens/keeps the dropdown open.
- On selecting an option (click): calls `onChange(option)`, sets the displayed text to `getOptionLabel(option)`, closes the dropdown.
- On blur without a selection matching the current text: no special reconciliation needed — Zod validation on submit catches an unselected/cleared field the same way it already catches an empty required field today.
- `isLoading` shows a "Carregando..." placeholder and disables typing/selection until the list resolves.

Generic over `T` so it isn't hardcoded to `RealUser` — this is the first search-select in the codebase, so keeping it option-shape-agnostic (rather than baking in "orthodontist" concerns) costs nothing extra here and avoids a rename if a second consumer shows up later.

## C. Nova page changes

`src/pages/Centro/ServiceOrders/Nova/index.tsx`:

- Zod schema: `orthodontistName` and `orthodontistEmail` (two `z.string()` fields) are replaced by one `orthodontist: z.custom<RealUser>((val) => val !== null && val !== undefined, 'Selecione um ortodontista.')`.
- `useOrthodontistsQuery()` is called alongside the existing `branchHooks.useList()`; its `isLoading`/`isError` feed the `SearchSelect`'s `isLoading` prop and a new inline error message ("Não foi possível carregar a lista de ortodontistas.") matching the existing `isBranchesError` pattern — the form's submit button is disabled while this list is loading or failed to load, since there's no way to select an orthodontist without it.
- The two `Input` fields for name/email are replaced by one `SearchSelect`, wired via React Hook Form's `Controller` (the standard pattern for a non-native form control):

```tsx
<Controller
  name="orthodontist"
  control={control}
  render={({ field }) => (
    <SearchSelect<RealUser>
      label="Ortodontista"
      options={orthodontists ?? []}
      isLoading={isLoadingOrthodontists}
      getOptionLabel={(o) => `${o.name} (${o.email})`}
      getOptionSearchText={(o) => `${o.name} ${o.email}`}
      value={field.value ?? null}
      onChange={field.onChange}
      error={errors.orthodontist?.message}
    />
  )}
/>
```

- `onSubmit` reads `values.orthodontist.email` and `values.orthodontist.name` (replacing today's `values.orthodontistEmail`/`values.orthodontistName`) when building the `mutate(...)` payload — `orthodontistEmail` and `patientName` (the LGPD stand-in) now both come from the same selected record instead of two independently typed strings.
- The existing 404/422 "Ortodontista não encontrado para este e-mail." inline error stays, now rendered under the `SearchSelect` instead of the old email `Input` — kept as defensive handling for the list going stale between page load and submit (e.g. the selected orthodontist's account is deleted mid-session), not expected to fire in the normal flow anymore.

## Testing

- `useOrthodontistsQuery` gets covered through its consumer (the Nova page test), matching this project's established pattern for hook-factory-style code — no standalone test file, same as `branchHooks`/`realServiceOrdersByBranchHooks`.
- `SearchSelect` gets its own test file (it's a genuinely reusable, standalone UI component — matching `Input.test.tsx`'s existing precedent): typing filters the visible options by name and by email, clicking an option calls `onChange` and closes the dropdown, `isLoading` disables interaction and shows the loading state, `error` renders the message.
- `Nova/index.test.tsx` updates: the existing "creates the service order..." test selects an orthodontist from a mocked `GET /users` response instead of typing name/email into two inputs; a new test covers the orthodontists-list-failed-to-load state (submit disabled, inline error shown); the existing validation-error and 404/422 tests adapt to the new single-field shape (a validation error when no orthodontist is selected, and the 404/422 message rendering under `SearchSelect`).

## Non-goals

No changes to `src/shared/api/Users/useUsersQuery.ts`, `useUsersMutation.ts`, or `src/@types/User.ts` — left exactly as they are, still dead/unused. No changes to the credits check, file upload, dentition, or planning-opinion logic. No server-side search/filtering (confirmed not to exist). No debounced fetching — a single eager fetch on mount, matching how `branchHooks.useList` already behaves on this same page.
