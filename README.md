# Doctor Ortho — Documentation Centers

Frontend for the **Documentation Centers** module of Doctor Ortho. Documentation Centers
are diagnostic imaging/documentation labs that serve orthodontists: a Center (which has N
branches, each with its own independent credit pool) pre-registers an orthodontist by
email + date of birth, then uploads exam files (X-rays, photos, models) under a Service
Order (OS). Those files are not visible to the orthodontist right away — the Dr. Orto
admin team downloads them, analyzes them, and publishes a PDF report the orthodontist can
then view. Service Orders carry real patient data — name and age, collected on Centro's
"New Service Order" form and shown on the OS Detail page — with no ownership check
restricting who can view a given order beyond broad role gating. Two roles use the
module: **Documentation Center** and **Admin** (orthodontist/dentist-type users resolve
to Admin as of the 2026-09-14 role merge — see `CLAUDE.md`'s "Auth & Roles" section).

This app talks to the existing Doctor Ortho Rails backend, which is extended with a
namespaced module (`DocumentationCenters::`) rather than a separate service.

> Status: early. Routing, layouts, and auth wiring exist for every documented route; most
> pages are still placeholders. The first real feature — the Branches list + create screen
> (`/centro/filiais`) — is built, along with the `createResourceHooks` factory it proves
> out. The Rails backend for this module does not exist yet, so all requests are served by
> an MSW mock layer (see [Mock backend](#mock-backend-vite_use_mocks)). See `CLAUDE.md`
> for the full module spec and `docs/superpowers/specs/` for design docs.

## Tech stack

| Layer | Technology |
|-------|------------|
| Framework | React + TypeScript + Vite |
| Routing | React Router v7 |
| Server state | TanStack Query |
| Forms | React Hook Form + Zod |
| HTTP client | Native `fetch`, wrapped by TanStack Query hooks |
| Auth & storage | Firebase (Auth + Storage) |
| Styling | Tailwind CSS v4 (CSS-first config in `src/index.css`, no `tailwind.config.js`) |
| UI components | Built from scratch with Tailwind — no component library |
| Testing | Vitest + Testing Library |
| Mock backend | MSW (`VITE_USE_MOCKS`) — stands in for the not-yet-built Rails module |

All UI text is in Brazilian Portuguese (pt-BR).

## Getting started

```bash
npm install
cp .env.example .env   # placeholder values — enough to boot locally
npm run dev
```

`.env.example` ships syntactically valid **dummy** Firebase values so a fresh clone boots
without crashing (`getAuth()` throws at import time on an empty API key). Sign-in will not
actually work until real Firebase project credentials are supplied. `VITE_API_BASE_URL`
defaults to the local Rails API at `http://localhost:3000/api`, and `VITE_USE_MOCKS`
defaults to `true` — see below.

### Mock backend (`VITE_USE_MOCKS`)

The Documentation Centers backend does not exist yet, so the app ships with a
[MSW](https://mswjs.io) mock server that intercepts API requests and answers them from
in-memory fixtures under `src/mocks/data/`.

| Value | Behaviour |
|-------|-----------|
| `VITE_USE_MOCKS=true` | `src/main.tsx` starts the MSW browser worker before rendering; requests matched by `src/mocks/handlers/` never reach the network |
| `false` / unset | No worker is started; every request goes to `VITE_API_BASE_URL` for real |

`.env.example` currently defaults it to `true` because there is no backend to talk to.
**Set it to `false` (or remove it) as soon as you point the app at a real Rails
instance** — it is a development-only convenience and must never be enabled in a
deployed environment.

Handlers match by path with a wildcard origin (`http.get('*/branches', …)`), so they
intercept regardless of what `VITE_API_BASE_URL` is set to. The worker script lives at
`public/mockServiceWorker.js`. If it fails to start, `main.tsx` logs the error and renders
the app anyway rather than showing a blank page.

Tests do **not** use the browser worker: MSW's `setupServer` is started locally inside the
test files that need it (`beforeAll`/`afterEach`/`afterAll`), never globally in
`src/test/setup.ts`, so it can't interfere with the suites that stub `fetch` directly.

## Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Type-check (`tsc -b`) then build for production |
| `npm run lint` | ESLint — zero warnings tolerated (`--max-warnings 0`) |
| `npm run preview` | Serve the production build locally |
| `npm test` | Run the test suite once (`vitest run`) |
| `npm run test:watch` | Run tests in watch mode |
| `npm run test:coverage` | Run tests with a coverage report |

## Conventions

### Import alias

`@/` maps to `src/` (configured in `tsconfig.app.json` and `vite.config.ts`). Use it for
all non-relative imports:

```ts
import { api } from '@/client/api'
import { useAuth } from '@/hooks/auth'
```

### API layer: `shared/api/<Domain>/`

Server state lives in one folder per domain under `src/shared/api/`. All hooks call
through `src/client/api.ts`, a small `fetch` wrapper that prefixes `VITE_API_BASE_URL`,
attaches the Firebase ID token as `Authorization: Bearer …`, and throws an `ApiError`
(carrying `status` and the parsed response `body`) on non-2xx responses.

#### `createResourceHooks` is the default pattern

`src/shared/api/createResourceHooks.ts` is a generic CRUD hook factory. Given a resource
path and a pt-BR entity label it returns `{ keys, useList, useGet, useCreate, useUpdate,
useDelete }`, with cache invalidation and success/error toasts already wired. **Use it for
every new domain** — a domain becomes a four-line file.

`src/shared/api/Branches/index.ts` is the reference example:

```ts
import type { Branch, CreateBranchInput } from '@/@types'
import { createResourceHooks } from '@/shared/api/createResourceHooks'

export const branchHooks = createResourceHooks<Branch, CreateBranchInput>('branches', {
  entityLabel: 'Filial',
})
```

`keys` is exported alongside the hooks so unrelated code (e.g. a future Service Orders
file-upload hook) can invalidate a domain's cache without reaching into hook internals.

#### `Users/` is a deliberate exception

`src/shared/api/Users/` (`useUsersQuery.ts` + `useUsersMutation.ts`) stays hand-rolled. It
is an orthodontist **lookup**, not a list: it must not fire until the caller has a search
term, so it needs `enabled: Boolean(params.email || params.cpf)`. The factory has no
conditional-fetch option today, so `Users/` keeps its bespoke hooks. Don't copy it for a
plain CRUD domain — copy `Branches/`. (If a second domain ever needs the same conditional
fetch, that's the signal to teach the factory about it and fold `Users/` back in.)

#### Adding a new API domain

1. Add the entity type (and its `Create…Input`) under `src/@types/` and export it from
   `src/@types/index.ts`.
2. Create `src/shared/api/<Domain>/index.ts` with a single factory instantiation:

   ```ts
   export const branchHooks = createResourceHooks<Branch, CreateBranchInput>('branches', {
     entityLabel: 'Filial',
   })
   ```

   The first argument is the API path segment (`/branches`); `entityLabel` is the pt-BR
   singular used in toast messages. (This is the actual call in
   `src/shared/api/Branches/index.ts` — see that file for the reference example in full,
   including where it deviates from the plain factory call.)
3. Until the Rails backend exists, add `src/mocks/handlers/<domain>.ts` with MSW handlers
   for the routes you call, seeded from a fixture in `src/mocks/data/<domain>.ts`, and
   register the exported handler array in `src/mocks/handlers/index.ts`. Without this the
   new domain has nothing to talk to when `VITE_USE_MOCKS=true`.

### Where things live

| Task | Start here |
|------|------------|
| Add a route | `src/routes/index.tsx` + `src/layout/paths.ts` |
| Add an API domain | `src/shared/api/<Domain>/index.ts` via `createResourceHooks` — see [Adding a new API domain](#adding-a-new-api-domain) |
| Add/adjust mock API data | `src/mocks/data/` + `src/mocks/handlers/` |
| Change auth logic | `src/hooks/auth.tsx` |
| Add a sidebar link | `src/layout/paths.ts` |
| Change role access | `src/layout/getAccessiblePaths.ts` + `src/routes/ProtectedRoute.tsx` |
| Theme tokens / dark mode | `src/index.css` (`@theme` block) + `src/hooks/useTheme.tsx` |

Dark mode uses Tailwind's class strategy: `useTheme()` toggles a `.dark` class on `<html>`,
and `src/index.css` declares `@custom-variant dark (&:where(.dark, .dark *))` so `dark:`
utilities follow that class rather than the OS preference.

## Open auth questions (read before building on the role model)

Two things from `CLAUDE.md`'s "Auth & Roles" section are **not settled**, so don't treat
the current implementation as final:

1. **Role model unconfirmed.** This module now has two top-level roles
   (`documentation_center` / `admin` — orthodontist/dentist-type users resolve to `admin`
   as of the 2026-09-14 role merge), read from a Firebase ID token
   custom claim. The main Rails app's real role model has not been verified — if it only
   has e.g. `user`/`admin`, Documentation Center may need to become a sub-type rather than
   a new top-level role, which changes `ProtectedRoute.tsx` and `getAccessiblePaths.ts`
   non-trivially.
2. **Server-side token verification status unknown.** It is unconfirmed whether the
   existing Firebase Auth integration verifies the ID token server-side in Rails. It may
   not. `ProtectedRoute` is a client-side navigation convenience only, never a security
   boundary — every new endpoint must verify the Firebase ID token (`ruby-jwt`/JWKS) and
   re-derive the role server-side.

Other open decisions (credit ledger reuse, credit pack purchase flow, branch registration
placement) are listed at the end of `CLAUDE.md`.
