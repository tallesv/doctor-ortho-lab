# Doctor Ortho — Documentation Centers

Frontend for the **Documentation Centers** module of Doctor Ortho. Documentation Centers
are diagnostic imaging/documentation labs that serve orthodontists: a Center (which has N
branches, each with its own independent credit pool) pre-registers an orthodontist by
email + date of birth, then uploads exam files (X-rays, photos, models) under a Service
Order (OS). Those files are not visible to the orthodontist right away — the Dr. Orto
admin team downloads them, analyzes them, and publishes a PDF report into the
orthodontist's "Reports" tab. Per LGPD, patient names never enter the system: a case is
identified only by the orthodontist's CPF/email and the OS number. Three roles use the
module: **Documentation Center**, **Orthodontist**, and **Admin**.

This app talks to the existing Doctor Ortho Rails backend, which is extended with a
namespaced module (`DocumentationCenters::`) rather than a separate service.

> Status: scaffolding. Routing, layouts, auth wiring, and placeholder pages exist for
> every documented route; business logic does not. See `CLAUDE.md` for the full module
> spec and `docs/superpowers/specs/` for design docs.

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
defaults to the local Rails API at `http://localhost:3000/api`.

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

Server state lives in one folder per domain under `src/shared/api/`, each exporting:

- `useXQuery` — read hooks built on `useQuery`
- `useXMutation` — write hooks built on `useMutation`, with cache invalidation and toast
  feedback

**`src/shared/api/Users/` is the reference pattern** (`useUsersQuery.ts` +
`useUsersMutation.ts`), covering orthodontist lookup and pre-registration. The
`DocumentationCenters/`, `Branches/`, and `ServiceOrders/` folders are placeholders — copy
the `Users/` shape when building them out.

All hooks call through `src/client/api.ts`, a small `fetch` wrapper that prefixes
`VITE_API_BASE_URL`, attaches the Firebase ID token as `Authorization: Bearer …`, and
throws an `ApiError` (carrying `status` and the parsed response `body`) on non-2xx
responses.

### Where things live

| Task | Start here |
|------|------------|
| Add a route | `src/routes/index.tsx` + `src/layout/paths.ts` |
| Add an API domain | `src/shared/api/<Domain>/` |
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

1. **Role model unconfirmed.** This module assumes three top-level roles
   (`documentation_center` / `orthodontist` / `admin`), read from a Firebase ID token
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
