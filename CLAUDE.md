# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository. This repo is the **Documentation Centers module** — a new frontend that integrates with the existing Doctor Ortho Rails backend as a namespaced module.

## Module Overview

Documentation Centers are a new type of user/service provider: diagnostic imaging/documentation labs that serve orthodontists. Main flow:

1. A Documentation Center has N **branches**, each with its own independent credit pool (packs of 250/500 credits).
2. The Center pre-registers an orthodontist by providing email + date of birth; the system automatically creates an account (email invite) if one doesn't already exist.
3. The Center uploads files (X-rays, photos, models) associated with a **Service Order (OS)**, linking them to the correct orthodontist.
4. Files are **not immediately visible to the orthodontist**. The Dr. Orto admin team downloads the files, analyzes them, generates a PDF report, and makes it available in the orthodontist's "Reports" tab.
5. **LGPD**: patient names never flow through the system. Only the orthodontist's CPF/email and the Service Order number identify a case.

Three roles interact with this module: **Documentation Center**, **Orthodontist**, **Admin**.

## Relationship to the Doctor Ortho monolith

Backend: same Rails app as the main Doctor Ortho product, extended with a namespaced module (e.g. `DocumentationCenters::`), not a separate service — see "Auth & Roles" below for an open question this raises.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | React + TypeScript + Vite |
| Routing | React Router v7 |
| Server State | TanStack Query |
| Client State | useState/useReducer by default; Zustand only if cross-component shared client state is actually needed |
| Forms | React Hook Form + Zod |
| HTTP Client | Native `fetch`, wrapped by TanStack Query hooks |
| Auth & Storage | Firebase (Auth + Storage) |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`, CSS-first config, no `tailwind.config.js`) |
| UI Components | Build from scratch with Tailwind |

## Development Commands

```bash
npm run dev           # Start dev server (Vite)
npm run build         # Type-check (tsc) then build
npm run lint          # ESLint — zero warnings tolerance
npm test              # Run tests
npm run test:watch    # Watch mode
npm run test:coverage # Coverage report
```

## Project Structure

```
src/
├── @types/           # Global TypeScript interfaces (DocumentationCenter, Branch, ServiceOrder, etc.)
├── assets/           # Static assets (logo, etc.)
├── client/
│   └── api.ts        # fetch wrapper (env-aware baseURL)
├── config/
│   └── firebase.ts   # Firebase initialization
├── hooks/
│   ├── auth.tsx       # Auth context + useAuth hook (Firebase session)
│   └── useTheme.tsx   # Light/dark mode
├── layout/
│   ├── DefaultLayout/       # Sidebar + navbar (authenticated pages)
│   ├── LoginLayout.tsx
│   ├── paths.ts              # Sidebar nav items (label, path, icon, roles)
│   └── getAccessiblePaths.ts # Filters paths by role
├── routes/
│   ├── index.tsx         # All route definitions
│   └── ProtectedRoute.tsx
├── shared/api/            # TanStack Query hooks, one folder per domain
│   ├── DocumentationCenters/
│   ├── Branches/
│   ├── ServiceOrders/
│   └── Users/             # reused — orthodontist pre-registration/lookup
├── pages/             # Page components (one folder per route)
├── components/        # Reusable UI components
│   └── Form/          # Input, Checkbox, etc.
└── utils/             # Helpers: Firebase upload/delete, formatting
```

## Key Entry Points

| Task | Start Here |
|------|------------|
| Add a new route | `src/routes/index.tsx` + `src/layout/paths.ts` |
| Add a new API domain | `src/shared/api/<Domain>/` |
| Modify auth logic | `src/hooks/auth.tsx` |
| Add a sidebar link | `src/layout/paths.ts` |
| Change role access | `src/layout/getAccessiblePaths.ts` + `ProtectedRoute.tsx` |

## Core Patterns

### Data Fetching

Every API domain in `src/shared/api/<Domain>/` exports:
- `useXQuery` — read hooks (`useQuery`)
- `useXMutation` — write hooks (`useMutation`) with cache invalidation and toast feedback

### Auth & Roles — ⚠️ open question, read before implementing

This module assumes three roles: Documentation Center, Orthodontist, Admin. Confirm against the main app's actual role model before building `ProtectedRoute`/`getAccessiblePaths` — if the main app's roles are more limited (e.g. only `user`/`admin`), decide whether Documentation Center becomes a new top-level role or a sub-type nested under an existing one. This changes the shape of `ProtectedRoute.tsx` and `getAccessiblePaths.ts` non-trivially.

Separately: confirm whether the main app's Firebase Auth integration verifies the ID token server-side in Rails. If not, this module's new endpoints should still be built with proper token verification (`ruby-jwt`/JWKS) from day one rather than trusting a client-supplied identifier.

### Routing Groups

| Group | Layout | Guard |
|-------|--------|-------|
| `/login`, `/sign-up` | LoginLayout | Public |
| `/centro/*` (Overview, Service Orders, Orthodontists, Branches, Settings) | DefaultLayout | Documentation Center role |
| `/orto/*` (Meus Relatórios, Settings) | DefaultLayout | Orthodontist role |
| `/admin/*` (Fila de Solicitações, Centros de Documentação, Orthodontists, Reports, Settings) | DefaultLayout | Admin role |

### State Management

| State Type | Solution |
|-----------|----------|
| Server / async data | TanStack Query |
| Form state | React Hook Form + Zod |
| Auth + theme | Context API |
| Local UI state | useState/useReducer |
| Shared cross-component client state (if needed) | Zustand |

## UI Guidelines

- Use **Tailwind CSS v4** as the primary and only styling solution. Build components from scratch — no component library.
- All UI text is in **Brazilian Portuguese (pt-BR)**.
- **Design reference:** `Dr_Orto_Prototype_dc.html` + `LogoDrOrtho.png` — not any earlier teal/gold mockup. Key tokens:
  - Logo gradient: `linear-gradient(45deg, #123fcb 0%, #00b7f2 100%)`; wordmark "Doctor" `#2563eb` + "Ortho" `#0ea5e9`
  - Primary action color: `#0ea5e9`
  - Light theme: page bg `#f3f4f6`, surface `#ffffff`, border `#e5e7eb`, text `#111827`/`#6b7280`
  - Dark theme (must be supported): page bg `#111827`, surface `#1f2937`, border `#374151`, text `#f3f4f6`/`#9ca3af`
  - Font: system sans-serif stack only (`ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`); OS codes in `ui-monospace, SFMono-Regular, monospace`
  - Status colors: aguardando análise = gray, em análise = amber (`#f59e0b`/`#fef3c7`), concluída = green (`#10b981`/`#d1fae5`)

## Imports

Path alias `@/` maps to `src/`. Use it for all non-relative imports.

## Open Decisions (confirm before implementing)

1. Role model: how does Documentation Center fit into the main app's existing roles? (see "Auth & Roles" above)
2. Does Firebase ID token verification happen server-side today? If not, is a fix landing before or alongside this module?
3. Is there an existing credit ledger mechanism to reuse, or does this module need its own?
4. Credit pack purchases (250/500) — dedicated screen, or part of an existing billing area?
5. Branch registration — its own flow, or part of the Center registration form?