# Project Scaffolding — Design

## Context

`doctor-ortho-lab` currently contains only the default Vite + React + JS template (`src/App.jsx`, `App.css`, template assets). None of the stack, structure, or conventions documented in `CLAUDE.md` exist yet: no TypeScript, no routing, no Tailwind, no Firebase, no TanStack Query, no tests, and the directory isn't a git repository.

This spec covers taking the project from that bare template to a navigable base shell matching CLAUDE.md's tech stack and structure — routing, layouts, auth scaffolding, and placeholder pages for every documented route — so that feature work (Center registration, Service Orders, credit management, etc.) has a real foundation to build on.

**Out of scope:** any actual feature/business logic, a working backend connection, a real Firebase project, or resolving the open questions in CLAUDE.md (role model confirmation, credit ledger design, credit pack purchase flow, branch registration flow). Those are explicitly deferred — this pass only builds the *shape* of the app.

**Design reference:** `~/Downloads/Doctor Ortho prototype refinement/Dr Orto Prototype.dc.html` (and its `uploads/` copy) — an HTML/JS prototype of the target UI. It confirms the navbar (hamburger, logo wordmark, dark-mode toggle, avatar) + collapsible sidebar (232px expanded / 64px icon-only) layout, and the exact per-role nav item lists used in Section D below. Colors/fonts come from CLAUDE.md's UI Guidelines section, which already encodes this prototype's tokens.

## A. Tooling & Dependencies

Convert the project from JS to TS and install the stack CLAUDE.md specifies:

- **Core**: `typescript`, `@types/node`; convert `vite.config.js` → `.ts`, `main.jsx` → `.tsx`; delete `App.jsx`/`App.css` and template assets (`react.svg`, `vite.svg`, `hero.png`, `icons.svg`) — replaced by real routing/layout
- **Routing**: `react-router` (v7)
- **Server state**: `@tanstack/react-query`
- **Forms**: `react-hook-form`, `zod`, `@hookform/resolvers`
- **HTTP/Auth**: `firebase` (Auth + Storage)
- **Styling**: `tailwindcss`, `@tailwindcss/vite`
- **Icons**: `lucide-react`
- **Testing**: `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`

## B. Project Structure & Config

- `tsconfig.json` (+ `tsconfig.app.json`/`tsconfig.node.json` as needed for Vite's TS template split) with `@/*` → `src/*` path alias, mirrored in `vite.config.ts` (`resolve.alias`)
- Tailwind v4 via the `@tailwindcss/vite` plugin, CSS-first config in `src/index.css`:
  - `@import "tailwindcss"` + `@theme` block encoding CLAUDE.md's tokens: brand gradient (`linear-gradient(45deg, #123fcb 0%, #00b7f2 100%)`), wordmark colors (`#2563eb` / `#0ea5e9`), primary action `#0ea5e9`, light theme (bg `#f3f4f6`, surface `#ffffff`, border `#e5e7eb`, text `#111827`/`#6b7280`), dark theme (bg `#111827`, surface `#1f2937`, border `#374151`, text `#f3f4f6`/`#9ca3af`), status colors (gray / amber `#f59e0b`+`#fef3c7` / green `#10b981`+`#d1fae5`), font stacks (`ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` and `ui-monospace, SFMono-Regular, monospace` for OS codes)
  - Dark mode via Tailwind's `class` strategy, toggled by `useTheme`
- `src/@types/` — initial interfaces stubbed from the domain model in CLAUDE.md: `DocumentationCenter`, `Branch`, `ServiceOrder`, `User` (orthodontist), `Role`
- Folder skeleton matching CLAUDE.md's tree: `assets/`, `client/`, `config/`, `hooks/`, `layout/`, `routes/`, `shared/api/`, `pages/`, `components/Form/`, `utils/`

## C. Auth & Roles

- `src/config/firebase.ts` — initializes Firebase from `import.meta.env.VITE_FIREBASE_*` vars; `.env.example` documents expected keys. All placeholder values — no real Firebase project exists yet, so auth will not functionally work until real config is supplied later.
- `src/hooks/auth.tsx` — `AuthProvider` + `useAuth()` wrapping Firebase's `onAuthStateChanged`, exposing `{ user, role, loading, signIn, signOut }`. `role` is one of `'documentation_center' | 'orthodontist' | 'admin'` — the placeholder 3-role model from CLAUDE.md, read from the ID token/custom claims, with an inline note flagging that this is unconfirmed against the real backend role model (per CLAUDE.md's open question).
- `src/routes/ProtectedRoute.tsx` — redirects unauthenticated users to `/login`; redirects authenticated users whose role doesn't match the route's allowed roles to their own role's home route.
- `src/layout/getAccessiblePaths.ts` — filters `paths.ts` nav items by the current role.

## D. Routing & Layouts

- `src/routes/index.tsx` — route tree: `/login`, `/sign-up` (public, `LoginLayout`); `/centro/*`, `/orto/*`, `/admin/*` (each behind `ProtectedRoute` + `DefaultLayout`).
- `src/layout/paths.ts` — nav config per role, matching the prototype exactly:
  - **Centro**: Visão Geral, Ordens de Serviço, Ortodontistas, Filiais, Configurações
  - **Orto**: Meus Relatórios, Configurações
  - **Admin**: Fila de Solicitações, Centros de Documentação, Ortodontistas, Relatórios, Configurações
- `src/layout/DefaultLayout/` — navbar (hamburger toggle, logo wordmark, dark-mode toggle, avatar) + collapsible sidebar (232px expanded ↔ 64px icon-only), built from scratch with Tailwind, matching the prototype's structure and CLAUDE.md's color tokens.
- `src/layout/LoginLayout.tsx` — centered auth card matching the prototype's login/signup screen.
- **Every route gets a placeholder page** under `src/pages/` (e.g. `pages/Centro/Overview`, `pages/Centro/ServiceOrders`, `pages/Centro/Orthodontists`, `pages/Centro/Branches`, `pages/Centro/Settings`, `pages/Orto/Reports`, `pages/Orto/Settings`, `pages/Admin/Queue`, `pages/Admin/DocumentationCenters`, `pages/Admin/Orthodontists`, `pages/Admin/Reports`, `pages/Admin/Settings`, plus `pages/Login`, `pages/SignUp`) — each a heading + "em construção" placeholder, enough to prove the nav/routing/guard tree is fully navigable end-to-end for all three roles.
- `src/hooks/useTheme.tsx` — light/dark mode via `localStorage` + `prefers-color-scheme`, toggling a `dark` class on `<html>`.

## E. API Layer Scaffold

- `src/client/api.ts` — `fetch` wrapper reading `baseURL` from `import.meta.env.VITE_API_BASE_URL` (placeholder — no reachable backend yet), attaches the Firebase ID token as `Authorization: Bearer` when present, throws on non-2xx responses.
- `src/shared/api/Users/` — the one fully-realized domain (orthodontist pre-registration/lookup, per CLAUDE.md's "reused" note), serving as the reference pattern: `useUsersQuery` / `useUserMutation` using TanStack Query, with cache invalidation and toast feedback on mutations.
- `src/shared/api/DocumentationCenters/`, `Branches/`, `ServiceOrders/` — folders created but left empty (placeholder only); their real hooks are feature work building on this scaffold, and some of their shapes depend on CLAUDE.md's still-open questions (credit ledger, credit packs).
- `src/main.tsx` wires up `QueryClientProvider`, `AuthProvider`, and the router.

## F. Testing Setup

- `vitest.config.ts` (or a `test` block in `vite.config.ts`) with `jsdom` environment and a setup file importing `@testing-library/jest-dom` matchers.
- `npm test` → `vitest run`, `npm run test:watch` → `vitest`, `npm run test:coverage` → `vitest run --coverage`.
- One smoke test (e.g. `ProtectedRoute` redirect behavior) proving the pipeline works end-to-end.

## G. Git

- `git init` plus `.gitignore` review (`.env`, `dist`, etc.).
- Incremental commits as each section lands: deps install → TS/Tailwind config → auth scaffold → routing/layout → API layer scaffold → testing setup → this design doc.

## Non-goals / explicitly deferred

- Real Firebase project config, real backend connectivity.
- Resolving CLAUDE.md's open questions (role model confirmation with backend, server-side token verification, credit ledger mechanism, credit pack purchase UI, branch registration flow placement).
- Any real feature logic beyond placeholder pages.
