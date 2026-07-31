# Project Scaffolding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Take `doctor-ortho-lab` from the bare Vite+React+JS template to a fully navigable TypeScript base shell matching CLAUDE.md's tech stack — routing, role-gated layouts, auth scaffolding, and a placeholder page for every documented route — ready for feature work to build on.

**Architecture:** A React Router v7 (declarative mode) route tree with three role-gated branches (`/centro`, `/orto`, `/admin`) sharing a `DefaultLayout` (navbar + collapsible sidebar), plus a public `LoginLayout` branch. Auth state comes from a Firebase-backed `AuthContext` exposing a `role` derived from an ID token custom claim. Server state flows through TanStack Query hooks in `shared/api/`, calling a thin `fetch` wrapper in `client/api.ts`. Every route renders a shared `Placeholder` component for now.

**Tech Stack:** React 19, TypeScript, Vite, React Router v7, TanStack Query, React Hook Form + Zod (installed, unused until real forms land), Firebase (Auth + Storage), Tailwind CSS v4, lucide-react (icons), sonner (toasts), Vitest + React Testing Library.

## Global Constraints

- Path alias `@/` maps to `src/` everywhere (CLAUDE.md).
- All UI-facing text is Brazilian Portuguese (pt-BR) (CLAUDE.md).
- Tailwind CSS v4 only — no UI component library; components are built from scratch (CLAUDE.md).
- `npm run lint` must pass with zero warnings (CLAUDE.md — "ESLint — zero warnings tolerance").
- Every unit with real logic gets a failing test written before its implementation (TDD).
- Commit after each task (incremental commits, per user instruction during brainstorming — see `docs/superpowers/specs/2026-07-30-project-scaffolding-design.md`).
- Backend is not reachable yet and no real Firebase project exists yet — all env-based config uses placeholder values (approved in the design spec).
- Role model is a placeholder 3-role set (`documentation_center` | `orthodontist` | `admin`) pending confirmation against the real backend (CLAUDE.md open question) — flag this with an inline comment where role is read from the ID token.

---

## File Structure Overview

```
src/
  vite-env.d.ts                          # Vite client types (Task 1)
  main.tsx                               # App entry, provider wiring (Task 1 minimal, Task 13 final)
  index.css                              # Tailwind import + @theme tokens (Task 3)
  @types/
    Role.ts, User.ts, DocumentationCenter.ts, Branch.ts, ServiceOrder.ts, index.ts   (Task 4)
  config/
    firebase.ts                          # Firebase app/auth/storage init (Task 5)
  hooks/
    useTheme.tsx                         # light/dark mode (Task 6)
    auth.tsx                             # AuthProvider + useAuth (Task 7)
  layout/
    paths.ts                             # NAV_ITEMS per role (Task 8)
    getAccessiblePaths.ts                # filters NAV_ITEMS by role (Task 8)
    DefaultLayout/
      Navbar.tsx, Sidebar.tsx, index.tsx (Task 10)
    LoginLayout.tsx                      (Task 11)
  routes/
    ProtectedRoute.tsx                   # auth/role guard (Task 9)
    index.tsx                            # AppRoutes route tree (Task 13)
  components/
    Placeholder.tsx                      (Task 12)
    Form/.gitkeep                        # empty, feature work (Task 1)
  pages/
    Login/index.tsx, SignUp/index.tsx
    Centro/{Overview,ServiceOrders,Orthodontists,Branches,Settings}/index.tsx
    Orto/{Reports,Settings}/index.tsx
    Admin/{Queue,DocumentationCenters,Orthodontists,Reports,Settings}/index.tsx
                                          (Task 12)
  client/
    api.ts                               # fetch wrapper (Task 14)
  shared/api/
    Users/useUsersQuery.ts, useUserMutation.ts   (Task 15)
    DocumentationCenters/.gitkeep, Branches/.gitkeep, ServiceOrders/.gitkeep  (Task 16)
  test/
    setup.ts                             # jest-dom matchers (Task 2)
  utils/
    cn.ts                                # class name join helper (Task 2)
.env.example                             (Task 5)
tsconfig.json, tsconfig.app.json, tsconfig.node.json   (Task 1)
vite.config.ts                           (Task 1, modified in Task 2 and Task 3)
eslint.config.js                         (Task 1)
```

---

### Task 1: TypeScript conversion & tooling baseline

**Files:**
- Modify: `package.json`
- Create: `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`
- Create: `vite.config.ts` — Delete: `vite.config.js`
- Create: `src/main.tsx`, `src/vite-env.d.ts` — Delete: `src/main.jsx`
- Delete: `src/App.jsx`, `src/App.css`, `src/assets/react.svg`, `src/assets/vite.svg`, `src/assets/hero.png`, `public/icons.svg`
- Modify: `index.html`
- Modify: `eslint.config.js`
- Create: `src/components/Form/.gitkeep`

**Interfaces:**
- Produces: a working `npm run build` / `npm run dev` / `npm run lint` pipeline on TypeScript, with `@/*` → `src/*` resolved by both Vite and `tsc`. All later tasks assume this baseline.

- [ ] **Step 1: Install all project dependencies**

```bash
npm install react-router @tanstack/react-query react-hook-form zod @hookform/resolvers firebase lucide-react sonner
npm install -D typescript @types/node tailwindcss @tailwindcss/vite typescript-eslint vitest @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom @vitest/coverage-v8
```

- [ ] **Step 2: Write `tsconfig.json`**

```json
{
  "files": [],
  "references": [
    { "path": "./tsconfig.app.json" },
    { "path": "./tsconfig.node.json" }
  ]
}
```

- [ ] **Step 3: Write `tsconfig.app.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "useDefineForClassFields": true,
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "noUncheckedSideEffectImports": true,
    "baseUrl": ".",
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": ["src"]
}
```

- [ ] **Step 4: Write `tsconfig.node.json`**

```json
{
  "compilerOptions": {
    "target": "ES2023",
    "lib": ["ES2023"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "moduleDetection": "force",
    "noEmit": true,
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "noUncheckedSideEffectImports": true
  },
  "include": ["vite.config.ts"]
}
```

- [ ] **Step 5: Write `vite.config.ts` and delete `vite.config.js`**

```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
```

```bash
rm vite.config.js
```

- [ ] **Step 6: Write `src/vite-env.d.ts`**

```ts
/// <reference types="vite/client" />
```

- [ ] **Step 7: Write minimal `src/main.tsx` and delete old entry/template files**

```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <div>Doctor Ortho</div>
  </StrictMode>,
)
```

```bash
rm src/main.jsx src/App.jsx src/App.css
rm src/assets/react.svg src/assets/vite.svg src/assets/hero.png
rm public/icons.svg
mkdir -p src/components/Form && touch src/components/Form/.gitkeep
```

- [ ] **Step 8: Update `index.html`**

```html
<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Doctor Ortho</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 9: Update `eslint.config.js` for TypeScript**

```js
import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      ...tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
])
```

- [ ] **Step 10: Update `package.json` scripts**

Set the `scripts` block to:

```json
{
  "dev": "vite",
  "build": "tsc -b && vite build",
  "lint": "eslint . --max-warnings 0",
  "preview": "vite preview"
}
```

(`test`, `test:watch`, `test:coverage` are added in Task 2.)

- [ ] **Step 11: Verify the pipeline**

```bash
npm run build
npm run lint
```

Expected: both exit 0. `dist/` is produced containing the built app.

- [ ] **Step 12: Commit**

```bash
git add -A
git commit -m "chore: convert project to TypeScript and install core dependencies"
```

---

### Task 2: Testing infrastructure + `cn` utility

**Files:**
- Modify: `package.json`, `vite.config.ts`
- Create: `src/test/setup.ts`
- Create: `src/utils/cn.ts`
- Test: `src/utils/cn.test.ts`

**Interfaces:**
- Consumes: nothing from prior tasks.
- Produces: `cn(...classes: (string | number | null | undefined | false)[]): string` — used by Task 10 (Sidebar/Navbar) for conditional class strings. A working `npm test` / `npm run test:watch` / `npm run test:coverage` pipeline.

- [ ] **Step 1: Write the failing test**

```ts
// src/utils/cn.test.ts
import { describe, it, expect } from 'vitest'
import { cn } from './cn'

describe('cn', () => {
  it('joins truthy class values with a space', () => {
    expect(cn('a', 'b', 'c')).toBe('a b c')
  })

  it('filters out falsy values', () => {
    expect(cn('a', false, null, undefined, 0, 'b')).toBe('a b')
  })
})
```

- [ ] **Step 2: Run it to confirm it fails**

```bash
npx vitest run src/utils/cn.test.ts
```

Expected: FAIL — `cn.ts` does not exist.

- [ ] **Step 3: Implement `cn`**

```ts
// src/utils/cn.ts
type ClassValue = string | number | null | undefined | false

export function cn(...classes: ClassValue[]): string {
  return classes.filter(Boolean).join(' ')
}
```

- [ ] **Step 4: Wire up Vitest in `vite.config.ts`**

```ts
/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
})
```

- [ ] **Step 5: Write `src/test/setup.ts`**

```ts
import '@testing-library/jest-dom/vitest'
```

- [ ] **Step 6: Add test scripts to `package.json`**

Add to `scripts`:

```json
{
  "test": "vitest run",
  "test:watch": "vitest",
  "test:coverage": "vitest run --coverage"
}
```

- [ ] **Step 7: Run the test to confirm it passes**

```bash
npm test
```

Expected: PASS — both `cn` assertions succeed.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "test: add Vitest + Testing Library infrastructure and cn utility"
```

---

### Task 3: Tailwind CSS v4 + design tokens

**Files:**
- Modify: `package.json` (already installed in Task 1), `vite.config.ts`
- Modify: `src/index.css`

**Interfaces:**
- Produces: Tailwind utility classes available everywhere via `src/index.css`; theme tokens (`--color-primary`, etc. via `@theme`) available for `dark:` variants used from Task 10 onward.

- [ ] **Step 1: Add the Tailwind Vite plugin**

```ts
// vite.config.ts
/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
})
```

- [ ] **Step 2: Write `src/index.css`**

```css
@import "tailwindcss";

@theme {
  --font-sans: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, monospace;

  --color-primary: #0ea5e9;
  --color-wordmark-doctor: #2563eb;
  --color-wordmark-ortho: #0ea5e9;

  --color-status-pending-bg: #f3f4f6;
  --color-status-pending-text: #4b5563;
  --color-status-review-bg: #fef3c7;
  --color-status-review-text: #f59e0b;
  --color-status-done-bg: #d1fae5;
  --color-status-done-text: #10b981;
}

html {
  font-family: var(--font-sans);
}
```

- [ ] **Step 3: Verify the build compiles Tailwind and the custom tokens**

```bash
npm run build
grep -r "0ea5e9" dist/assets/*.css
```

Expected: `npm run build` exits 0, and the `grep` finds the primary color hex compiled into the output CSS.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "feat: add Tailwind CSS v4 with design tokens"
```

---

### Task 4: Domain types

**Files:**
- Create: `src/@types/Role.ts`, `src/@types/User.ts`, `src/@types/DocumentationCenter.ts`, `src/@types/Branch.ts`, `src/@types/ServiceOrder.ts`, `src/@types/index.ts`

**Interfaces:**
- Produces: `Role`, `User`, `DocumentationCenter`, `Branch`, `ServiceOrder` types, all re-exported from `@/@types`. Consumed by Tasks 5, 7, 8, 9, 10, 15.

- [ ] **Step 1: Write `src/@types/Role.ts`**

```ts
export type Role = 'documentation_center' | 'orthodontist' | 'admin'
```

- [ ] **Step 2: Write `src/@types/User.ts`**

```ts
import type { Role } from './Role'

export interface User {
  id: string
  email: string
  cpf: string
  dateOfBirth: string
  name?: string
  role: Role
  createdAt: string
}
```

- [ ] **Step 3: Write `src/@types/DocumentationCenter.ts`**

```ts
export interface DocumentationCenter {
  id: string
  name: string
  cnpj: string
  phone: string
  responsibleName: string
  email: string
  createdAt: string
}
```

- [ ] **Step 4: Write `src/@types/Branch.ts`**

```ts
export interface Branch {
  id: string
  documentationCenterId: string
  name: string
  city: string
  state: string
  creditBalance: number
  createdAt: string
}
```

- [ ] **Step 5: Write `src/@types/ServiceOrder.ts`**

```ts
export type ServiceOrderStatus = 'aguardando_analise' | 'em_analise' | 'concluida'

export interface ServiceOrder {
  id: string
  number: string
  branchId: string
  orthodontistId: string
  status: ServiceOrderStatus
  createdAt: string
  reportUrl?: string
}
```

- [ ] **Step 6: Write `src/@types/index.ts`**

```ts
export type { Role } from './Role'
export type { User } from './User'
export type { DocumentationCenter } from './DocumentationCenter'
export type { Branch } from './Branch'
export type { ServiceOrder, ServiceOrderStatus } from './ServiceOrder'
```

- [ ] **Step 7: Verify types compile**

```bash
npm run build
```

Expected: exits 0.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat: add domain type definitions"
```

---

### Task 5: Firebase config scaffold

**Files:**
- Create: `.env.example`
- Modify: `.gitignore`
- Create: `src/config/firebase.ts`
- Test: `src/config/firebase.test.ts`

**Interfaces:**
- Consumes: `import.meta.env.VITE_FIREBASE_*` (placeholder values).
- Produces: `app` (FirebaseApp), `auth` (Auth), `storage` (FirebaseStorage) exported from `@/config/firebase`. Consumed by Tasks 7 and 14.

- [ ] **Step 1: Write the failing test**

```ts
// src/config/firebase.test.ts
import { describe, it, expect, vi } from 'vitest'

const mockApp = { name: 'mock-app' }
const mockAuth = { name: 'mock-auth' }
const mockStorage = { name: 'mock-storage' }

vi.mock('firebase/app', () => ({
  initializeApp: vi.fn(() => mockApp),
}))
vi.mock('firebase/auth', () => ({
  getAuth: vi.fn(() => mockAuth),
}))
vi.mock('firebase/storage', () => ({
  getStorage: vi.fn(() => mockStorage),
}))

describe('config/firebase', () => {
  it('initializes and exports firebase app, auth, and storage', async () => {
    const { app, auth, storage } = await import('./firebase')
    expect(app).toBe(mockApp)
    expect(auth).toBe(mockAuth)
    expect(storage).toBe(mockStorage)
  })
})
```

- [ ] **Step 2: Run it to confirm it fails**

```bash
npx vitest run src/config/firebase.test.ts
```

Expected: FAIL — `firebase.ts` does not exist.

- [ ] **Step 3: Write `.env.example`**

```
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_API_BASE_URL=http://localhost:3000/api
```

- [ ] **Step 4: Add `.env` to `.gitignore`**

Append to `.gitignore`:

```
.env
```

- [ ] **Step 5: Write `src/config/firebase.ts`**

```ts
import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getStorage } from 'firebase/storage'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

export const app = initializeApp(firebaseConfig)
export const auth = getAuth(app)
export const storage = getStorage(app)
```

- [ ] **Step 6: Run the test to confirm it passes**

```bash
npx vitest run src/config/firebase.test.ts
```

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: scaffold Firebase config with placeholder env vars"
```

---

### Task 6: `useTheme` hook

**Files:**
- Create: `src/hooks/useTheme.tsx`
- Test: `src/hooks/useTheme.test.tsx`

**Interfaces:**
- Produces: `useTheme(): { theme: 'light' | 'dark'; toggleTheme: () => void }`. Consumed by Task 10 (Navbar).

- [ ] **Step 1: Write the failing test**

```tsx
// src/hooks/useTheme.test.tsx
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useTheme } from './useTheme'

describe('useTheme', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove('dark')
  })

  afterEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove('dark')
  })

  it('defaults to light theme when nothing is stored', () => {
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })

  it('toggles to dark theme, updates the html class, and persists to localStorage', () => {
    const { result } = renderHook(() => useTheme())

    act(() => {
      result.current.toggleTheme()
    })

    expect(result.current.theme).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(localStorage.getItem('theme')).toBe('dark')
  })

  it('reads a previously stored theme on mount', () => {
    localStorage.setItem('theme', 'dark')
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })
})
```

- [ ] **Step 2: Run it to confirm it fails**

```bash
npx vitest run src/hooks/useTheme.test.tsx
```

Expected: FAIL — `useTheme.tsx` does not exist.

- [ ] **Step 3: Implement `useTheme`**

```tsx
// src/hooks/useTheme.tsx
import { useEffect, useState } from 'react'

type Theme = 'light' | 'dark'

function getInitialTheme(): Theme {
  const stored = localStorage.getItem('theme')
  if (stored === 'light' || stored === 'dark') return stored
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(getInitialTheme)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    localStorage.setItem('theme', theme)
  }, [theme])

  function toggleTheme() {
    setTheme((current) => (current === 'dark' ? 'light' : 'dark'))
  }

  return { theme, toggleTheme }
}
```

- [ ] **Step 4: Run the test to confirm it passes**

```bash
npx vitest run src/hooks/useTheme.test.tsx
```

Expected: PASS — all three cases succeed.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add useTheme hook for light/dark mode"
```

---

### Task 7: Auth context (`useAuth`)

**Files:**
- Create: `src/hooks/auth.tsx`
- Test: `src/hooks/auth.test.tsx`

**Interfaces:**
- Consumes: `auth` from `@/config/firebase` (Task 5), `Role` from `@/@types` (Task 4).
- Produces: `AuthProvider({ children })`, `useAuth(): { user: FirebaseUser | null; role: Role | null; loading: boolean; signIn: (email: string, password: string) => Promise<void>; signOut: () => Promise<void> }`. Consumed by Tasks 9 and 10.

- [ ] **Step 1: Write the failing test**

```tsx
// src/hooks/auth.test.tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { onAuthStateChanged, getIdTokenResult } from 'firebase/auth'
import { AuthProvider, useAuth } from './auth'

vi.mock('@/config/firebase', () => ({ auth: {} }))
vi.mock('firebase/auth', () => ({
  onAuthStateChanged: vi.fn(),
  getIdTokenResult: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
}))

const mockedOnAuthStateChanged = vi.mocked(onAuthStateChanged)
const mockedGetIdTokenResult = vi.mocked(getIdTokenResult)

function Consumer() {
  const { user, role, loading } = useAuth()
  if (loading) return <div>loading</div>
  return <div>{user ? `user:${role}` : 'no user'}</div>
}

describe('AuthProvider / useAuth', () => {
  beforeEach(() => {
    mockedOnAuthStateChanged.mockReset()
    mockedGetIdTokenResult.mockReset()
  })

  it('starts in a loading state', () => {
    mockedOnAuthStateChanged.mockImplementation(() => () => {})
    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )
    expect(screen.getByText('loading')).toBeInTheDocument()
  })

  it('exposes the role read from the ID token custom claim once signed in', async () => {
    mockedGetIdTokenResult.mockResolvedValue({ claims: { role: 'admin' } } as never)
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)({ uid: '1' })
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() => expect(screen.getByText('user:admin')).toBeInTheDocument())
  })

  it('exposes a null user and role when signed out', async () => {
    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      ;(callback as (user: unknown) => void)(null)
      return () => {}
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() => expect(screen.getByText('no user')).toBeInTheDocument())
  })
})
```

- [ ] **Step 2: Run it to confirm it fails**

```bash
npx vitest run src/hooks/auth.test.tsx
```

Expected: FAIL — `auth.tsx` does not exist.

- [ ] **Step 3: Implement `AuthProvider` / `useAuth`**

```tsx
// src/hooks/auth.tsx
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  getIdTokenResult,
  type User as FirebaseUser,
} from 'firebase/auth'
import { auth } from '@/config/firebase'
import type { Role } from '@/@types'

interface AuthContextValue {
  user: FirebaseUser | null
  role: Role | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<FirebaseUser | null>(null)
  const [role, setRole] = useState<Role | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser)

      if (firebaseUser) {
        // Role is read from a custom claim on the Firebase ID token. This
        // assumes the backend sets a `role` claim — unconfirmed against the
        // main app's real role model (see CLAUDE.md's Auth & Roles open question).
        const tokenResult = await getIdTokenResult(firebaseUser)
        setRole((tokenResult.claims.role as Role | undefined) ?? null)
      } else {
        setRole(null)
      }

      setLoading(false)
    })

    return unsubscribe
  }, [])

  async function signIn(email: string, password: string) {
    await signInWithEmailAndPassword(auth, email, password)
  }

  async function signOut() {
    await firebaseSignOut(auth)
  }

  return (
    <AuthContext.Provider value={{ user, role, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
```

- [ ] **Step 4: Run the test to confirm it passes**

```bash
npx vitest run src/hooks/auth.test.tsx
```

Expected: PASS — all three cases succeed.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add AuthProvider and useAuth hook"
```

---

### Task 8: Nav config + `getAccessiblePaths`

**Files:**
- Create: `src/layout/paths.ts`
- Create: `src/layout/getAccessiblePaths.ts`
- Test: `src/layout/getAccessiblePaths.test.ts`

**Interfaces:**
- Consumes: `Role` from `@/@types` (Task 4).
- Produces: `NavItem` type and `NAV_ITEMS: NavItem[]` from `@/layout/paths`; `getAccessiblePaths(role: Role | null): NavItem[]` from `@/layout/getAccessiblePaths`. Consumed by Task 10 (Sidebar) and Task 13 (route paths must match `NAV_ITEMS` paths exactly).

- [ ] **Step 1: Write `src/layout/paths.ts`**

```ts
import { LayoutDashboard, FileText, Users, Building2, Settings, ListChecks, type LucideIcon } from 'lucide-react'
import type { Role } from '@/@types'

export interface NavItem {
  label: string
  path: string
  icon: LucideIcon
  roles: Role[]
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Visão Geral', path: '/centro', icon: LayoutDashboard, roles: ['documentation_center'] },
  { label: 'Ordens de Serviço', path: '/centro/ordens-de-servico', icon: FileText, roles: ['documentation_center'] },
  { label: 'Ortodontistas', path: '/centro/ortodontistas', icon: Users, roles: ['documentation_center'] },
  { label: 'Filiais', path: '/centro/filiais', icon: Building2, roles: ['documentation_center'] },
  { label: 'Configurações', path: '/centro/configuracoes', icon: Settings, roles: ['documentation_center'] },

  { label: 'Meus Relatórios', path: '/orto', icon: FileText, roles: ['orthodontist'] },
  { label: 'Configurações', path: '/orto/configuracoes', icon: Settings, roles: ['orthodontist'] },

  { label: 'Fila de Solicitações', path: '/admin', icon: ListChecks, roles: ['admin'] },
  { label: 'Centros de Documentação', path: '/admin/centros-de-documentacao', icon: Building2, roles: ['admin'] },
  { label: 'Ortodontistas', path: '/admin/ortodontistas', icon: Users, roles: ['admin'] },
  { label: 'Relatórios', path: '/admin/relatorios', icon: FileText, roles: ['admin'] },
  { label: 'Configurações', path: '/admin/configuracoes', icon: Settings, roles: ['admin'] },
]
```

- [ ] **Step 2: Write the failing test for `getAccessiblePaths`**

```ts
// src/layout/getAccessiblePaths.test.ts
import { describe, it, expect } from 'vitest'
import { getAccessiblePaths } from './getAccessiblePaths'

describe('getAccessiblePaths', () => {
  it('returns only items accessible to the documentation_center role', () => {
    const items = getAccessiblePaths('documentation_center')
    expect(items.map((item) => item.label)).toEqual([
      'Visão Geral',
      'Ordens de Serviço',
      'Ortodontistas',
      'Filiais',
      'Configurações',
    ])
  })

  it('returns only items accessible to the orthodontist role', () => {
    const items = getAccessiblePaths('orthodontist')
    expect(items.map((item) => item.label)).toEqual(['Meus Relatórios', 'Configurações'])
  })

  it('returns an empty array when role is null', () => {
    expect(getAccessiblePaths(null)).toEqual([])
  })
})
```

- [ ] **Step 3: Run it to confirm it fails**

```bash
npx vitest run src/layout/getAccessiblePaths.test.ts
```

Expected: FAIL — `getAccessiblePaths.ts` does not exist.

- [ ] **Step 4: Implement `getAccessiblePaths`**

```ts
// src/layout/getAccessiblePaths.ts
import { NAV_ITEMS, type NavItem } from './paths'
import type { Role } from '@/@types'

export function getAccessiblePaths(role: Role | null): NavItem[] {
  if (!role) return []
  return NAV_ITEMS.filter((item) => item.roles.includes(role))
}
```

- [ ] **Step 5: Run the test to confirm it passes**

```bash
npx vitest run src/layout/getAccessiblePaths.test.ts
```

Expected: PASS — all three cases succeed.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: add role-based nav config and getAccessiblePaths"
```

---

### Task 9: `ProtectedRoute`

**Files:**
- Create: `src/routes/ProtectedRoute.tsx`
- Test: `src/routes/ProtectedRoute.test.tsx`

**Interfaces:**
- Consumes: `useAuth` from `@/hooks/auth` (Task 7), `Role` from `@/@types` (Task 4).
- Produces: `ProtectedRoute({ allowedRoles: Role[] })` (renders `<Outlet />` or redirects), `ROLE_HOME_PATH: Record<Role, string>`. Consumed by Task 13.

- [ ] **Step 1: Write the failing test**

```tsx
// src/routes/ProtectedRoute.test.tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router'
import { ProtectedRoute } from './ProtectedRoute'
import { useAuth } from '@/hooks/auth'
import type { Role } from '@/@types'

vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

function renderProtected(allowedRoles: Role[], initialPath = '/protected') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route element={<ProtectedRoute allowedRoles={allowedRoles} />}>
          <Route path="/protected" element={<div>Protected content</div>} />
        </Route>
        <Route path="/login" element={<div>Login page</div>} />
        <Route path="/centro" element={<div>Centro home</div>} />
        <Route path="/orto" element={<div>Orto home</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('ProtectedRoute', () => {
  beforeEach(() => {
    mockedUseAuth.mockReset()
  })

  it('renders no protected content while auth is resolving', () => {
    mockedUseAuth.mockReturnValue({ user: null, role: null, loading: true, signIn: vi.fn(), signOut: vi.fn() })
    renderProtected(['admin'])
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument()
  })

  it('redirects to /login when unauthenticated', () => {
    mockedUseAuth.mockReturnValue({ user: null, role: null, loading: false, signIn: vi.fn(), signOut: vi.fn() })
    renderProtected(['admin'])
    expect(screen.getByText('Login page')).toBeInTheDocument()
  })

  it("redirects to the user's home when authenticated with the wrong role", () => {
    mockedUseAuth.mockReturnValue({
      user: { uid: '1' } as never,
      role: 'orthodontist',
      loading: false,
      signIn: vi.fn(),
      signOut: vi.fn(),
    })
    renderProtected(['admin'])
    expect(screen.getByText('Orto home')).toBeInTheDocument()
  })

  it('renders the protected content when the role matches', () => {
    mockedUseAuth.mockReturnValue({
      user: { uid: '1' } as never,
      role: 'admin',
      loading: false,
      signIn: vi.fn(),
      signOut: vi.fn(),
    })
    renderProtected(['admin'])
    expect(screen.getByText('Protected content')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run it to confirm it fails**

```bash
npx vitest run src/routes/ProtectedRoute.test.tsx
```

Expected: FAIL — `ProtectedRoute.tsx` does not exist.

- [ ] **Step 3: Implement `ProtectedRoute`**

```tsx
// src/routes/ProtectedRoute.tsx
import { Navigate, Outlet } from 'react-router'
import { useAuth } from '@/hooks/auth'
import type { Role } from '@/@types'

export const ROLE_HOME_PATH: Record<Role, string> = {
  documentation_center: '/centro',
  orthodontist: '/orto',
  admin: '/admin',
}

interface ProtectedRouteProps {
  allowedRoles: Role[]
}

export function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { user, role, loading } = useAuth()

  if (loading) {
    return null
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (!role || !allowedRoles.includes(role)) {
    return <Navigate to={role ? ROLE_HOME_PATH[role] : '/login'} replace />
  }

  return <Outlet />
}
```

- [ ] **Step 4: Run the test to confirm it passes**

```bash
npx vitest run src/routes/ProtectedRoute.test.tsx
```

Expected: PASS — all four cases succeed.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add ProtectedRoute auth/role guard"
```

---

### Task 10: `DefaultLayout` (Navbar + Sidebar)

**Files:**
- Create: `src/layout/DefaultLayout/Navbar.tsx`
- Create: `src/layout/DefaultLayout/Sidebar.tsx`
- Create: `src/layout/DefaultLayout/index.tsx`
- Test: `src/layout/DefaultLayout/Sidebar.test.tsx`

**Interfaces:**
- Consumes: `useTheme` (Task 6), `useAuth` (Task 7), `getAccessiblePaths` (Task 8), `cn` (Task 2).
- Produces: default export `DefaultLayout()` — renders `<Navbar />`, `<Sidebar />`, and `<Outlet />`. Consumed by Task 13.

- [ ] **Step 1: Write the failing test for `Sidebar`**

```tsx
// src/layout/DefaultLayout/Sidebar.test.tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import Sidebar from './Sidebar'

describe('Sidebar', () => {
  it('renders the nav items accessible to the given role, expanded', () => {
    render(
      <MemoryRouter>
        <Sidebar role="documentation_center" collapsed={false} />
      </MemoryRouter>,
    )

    expect(screen.getByRole('link', { name: /Visão Geral/ })).toHaveAttribute('href', '/centro')
    expect(screen.getByRole('link', { name: /Filiais/ })).toHaveAttribute('href', '/centro/filiais')
    expect(screen.queryByText('Fila de Solicitações')).not.toBeInTheDocument()
  })

  it('hides text labels when collapsed', () => {
    render(
      <MemoryRouter>
        <Sidebar role="orthodontist" collapsed />
      </MemoryRouter>,
    )

    expect(screen.queryByText('Meus Relatórios')).not.toBeInTheDocument()
  })

  it('renders nothing when role is null', () => {
    render(
      <MemoryRouter>
        <Sidebar role={null} collapsed={false} />
      </MemoryRouter>,
    )

    expect(screen.queryAllByRole('link')).toHaveLength(0)
  })
})
```

- [ ] **Step 2: Run it to confirm it fails**

```bash
npx vitest run src/layout/DefaultLayout/Sidebar.test.tsx
```

Expected: FAIL — `Sidebar.tsx` does not exist.

- [ ] **Step 3: Implement `Sidebar`**

```tsx
// src/layout/DefaultLayout/Sidebar.tsx
import { NavLink } from 'react-router'
import { getAccessiblePaths } from '@/layout/getAccessiblePaths'
import { cn } from '@/utils/cn'
import type { Role } from '@/@types'

interface SidebarProps {
  role: Role | null
  collapsed: boolean
}

export default function Sidebar({ role, collapsed }: SidebarProps) {
  const items = getAccessiblePaths(role)

  return (
    <nav
      className={cn(
        'flex flex-col gap-1 border-r border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-800',
        collapsed ? 'w-16' : 'w-[232px]',
      )}
    >
      {items.map(({ label, path, icon: Icon }) => (
        <NavLink
          key={path}
          to={path}
          end
          className={({ isActive }) =>
            cn(
              'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium',
              isActive
                ? 'bg-sky-50 text-sky-600 dark:bg-sky-950 dark:text-sky-400'
                : 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700',
            )
          }
        >
          <Icon size={18} />
          {!collapsed && <span>{label}</span>}
        </NavLink>
      ))}
    </nav>
  )
}
```

- [ ] **Step 4: Run the test to confirm it passes**

```bash
npx vitest run src/layout/DefaultLayout/Sidebar.test.tsx
```

Expected: PASS — all three cases succeed.

- [ ] **Step 5: Implement `Navbar`**

```tsx
// src/layout/DefaultLayout/Navbar.tsx
import { Menu, Sun, Moon } from 'lucide-react'
import { useTheme } from '@/hooks/useTheme'

interface NavbarProps {
  onToggleSidebar: () => void
}

export default function Navbar({ onToggleSidebar }: NavbarProps) {
  const { theme, toggleTheme } = useTheme()

  return (
    <header className="flex h-16 items-center justify-between border-b border-gray-200 bg-white px-4 dark:border-gray-700 dark:bg-gray-800">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="Alternar menu lateral"
          className="rounded-md p-2 text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700"
        >
          <Menu size={20} />
        </button>
        <div className="flex items-center gap-2">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold text-white"
            style={{ background: 'linear-gradient(45deg, #123fcb 0%, #00b7f2 100%)' }}
          >
            D
          </div>
          <span className="text-lg font-semibold">
            <span style={{ color: '#2563eb' }}>Doctor</span>
            <span style={{ color: '#0ea5e9' }}>Ortho</span>
          </span>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Alternar tema"
          className="rounded-md p-2 text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700"
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-500 text-sm font-semibold text-white">
          U
        </div>
      </div>
    </header>
  )
}
```

- [ ] **Step 6: Implement `DefaultLayout`**

```tsx
// src/layout/DefaultLayout/index.tsx
import { useState } from 'react'
import { Outlet } from 'react-router'
import { useAuth } from '@/hooks/auth'
import Navbar from './Navbar'
import Sidebar from './Sidebar'

export default function DefaultLayout() {
  const { role } = useAuth()
  const [collapsed, setCollapsed] = useState(false)

  return (
    <div className="flex h-screen flex-col bg-gray-100 dark:bg-gray-900">
      <Navbar onToggleSidebar={() => setCollapsed((prev) => !prev)} />
      <div className="flex flex-1 overflow-hidden">
        <Sidebar role={role} collapsed={collapsed} />
        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
```

- [ ] **Step 7: Verify the full build still compiles**

```bash
npm run build
```

Expected: exits 0.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat: add DefaultLayout with Navbar and Sidebar"
```

---

### Task 11: `LoginLayout`

**Files:**
- Create: `src/layout/LoginLayout.tsx`
- Test: `src/layout/LoginLayout.test.tsx`

**Interfaces:**
- Produces: default export `LoginLayout()` — centered auth card wrapper rendering `<Outlet />`. Consumed by Task 13.

- [ ] **Step 1: Write the failing test**

```tsx
// src/layout/LoginLayout.test.tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router'
import LoginLayout from './LoginLayout'

describe('LoginLayout', () => {
  it('renders the wordmark and the nested route content', () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route element={<LoginLayout />}>
            <Route path="/login" element={<div>child content</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByText('Doctor')).toBeInTheDocument()
    expect(screen.getByText('Ortho')).toBeInTheDocument()
    expect(screen.getByText('child content')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run it to confirm it fails**

```bash
npx vitest run src/layout/LoginLayout.test.tsx
```

Expected: FAIL — `LoginLayout.tsx` does not exist.

- [ ] **Step 3: Implement `LoginLayout`**

```tsx
// src/layout/LoginLayout.tsx
import { Outlet } from 'react-router'

export default function LoginLayout() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100 p-4 dark:bg-gray-900">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <div className="mb-6 flex flex-col items-center gap-2">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-xl text-lg font-bold text-white"
            style={{ background: 'linear-gradient(45deg, #123fcb 0%, #00b7f2 100%)' }}
          >
            D
          </div>
          <span className="text-xl font-semibold">
            <span style={{ color: '#2563eb' }}>Doctor</span>
            <span style={{ color: '#0ea5e9' }}>Ortho</span>
          </span>
        </div>
        <Outlet />
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Run the test to confirm it passes**

```bash
npx vitest run src/layout/LoginLayout.test.tsx
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add LoginLayout"
```

---

### Task 12: `Placeholder` component + pages for every route

**Files:**
- Create: `src/components/Placeholder.tsx`
- Test: `src/components/Placeholder.test.tsx`
- Create: `src/pages/Login/index.tsx`, `src/pages/SignUp/index.tsx`
- Create: `src/pages/Centro/Overview/index.tsx`, `src/pages/Centro/ServiceOrders/index.tsx`, `src/pages/Centro/Orthodontists/index.tsx`, `src/pages/Centro/Branches/index.tsx`, `src/pages/Centro/Settings/index.tsx`
- Create: `src/pages/Orto/Reports/index.tsx`, `src/pages/Orto/Settings/index.tsx`
- Create: `src/pages/Admin/Queue/index.tsx`, `src/pages/Admin/DocumentationCenters/index.tsx`, `src/pages/Admin/Orthodontists/index.tsx`, `src/pages/Admin/Reports/index.tsx`, `src/pages/Admin/Settings/index.tsx`

**Interfaces:**
- Produces: `Placeholder({ title, description? }): JSX.Element`, and one default-exported page component per route (names below), each rendering `<Placeholder title="..." />`. Consumed by Task 13.

- [ ] **Step 1: Write the failing test for `Placeholder`**

```tsx
// src/components/Placeholder.test.tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import Placeholder from './Placeholder'

describe('Placeholder', () => {
  it('renders the title and the "em construção" notice', () => {
    render(<Placeholder title="Visão Geral" />)
    expect(screen.getByRole('heading', { name: 'Visão Geral' })).toBeInTheDocument()
    expect(screen.getByText('Em construção.')).toBeInTheDocument()
  })

  it('renders an optional description', () => {
    render(<Placeholder title="Filiais" description="Gerencie suas filiais." />)
    expect(screen.getByText('Gerencie suas filiais.')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run it to confirm it fails**

```bash
npx vitest run src/components/Placeholder.test.tsx
```

Expected: FAIL — `Placeholder.tsx` does not exist.

- [ ] **Step 3: Implement `Placeholder`**

```tsx
// src/components/Placeholder.tsx
interface PlaceholderProps {
  title: string
  description?: string
}

export default function Placeholder({ title, description }: PlaceholderProps) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-gray-200 bg-white p-8 dark:border-gray-700 dark:bg-gray-800">
      <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{title}</h1>
      {description && <p className="text-sm text-gray-500 dark:text-gray-400">{description}</p>}
      <p className="text-sm text-gray-400 dark:text-gray-500">Em construção.</p>
    </div>
  )
}
```

- [ ] **Step 4: Run the test to confirm it passes**

```bash
npx vitest run src/components/Placeholder.test.tsx
```

Expected: PASS.

- [ ] **Step 5: Write the page files**

```tsx
// src/pages/Login/index.tsx
import Placeholder from '@/components/Placeholder'

export default function LoginPage() {
  return <Placeholder title="Entrar" />
}
```

```tsx
// src/pages/SignUp/index.tsx
import Placeholder from '@/components/Placeholder'

export default function SignUpPage() {
  return <Placeholder title="Cadastrar Centro de Documentação" />
}
```

```tsx
// src/pages/Centro/Overview/index.tsx
import Placeholder from '@/components/Placeholder'

export default function CentroOverviewPage() {
  return <Placeholder title="Visão Geral" />
}
```

```tsx
// src/pages/Centro/ServiceOrders/index.tsx
import Placeholder from '@/components/Placeholder'

export default function CentroServiceOrdersPage() {
  return <Placeholder title="Ordens de Serviço" />
}
```

```tsx
// src/pages/Centro/Orthodontists/index.tsx
import Placeholder from '@/components/Placeholder'

export default function CentroOrthodontistsPage() {
  return <Placeholder title="Ortodontistas" />
}
```

```tsx
// src/pages/Centro/Branches/index.tsx
import Placeholder from '@/components/Placeholder'

export default function CentroBranchesPage() {
  return <Placeholder title="Filiais" />
}
```

```tsx
// src/pages/Centro/Settings/index.tsx
import Placeholder from '@/components/Placeholder'

export default function CentroSettingsPage() {
  return <Placeholder title="Configurações" />
}
```

```tsx
// src/pages/Orto/Reports/index.tsx
import Placeholder from '@/components/Placeholder'

export default function OrtoReportsPage() {
  return <Placeholder title="Meus Relatórios" />
}
```

```tsx
// src/pages/Orto/Settings/index.tsx
import Placeholder from '@/components/Placeholder'

export default function OrtoSettingsPage() {
  return <Placeholder title="Configurações" />
}
```

```tsx
// src/pages/Admin/Queue/index.tsx
import Placeholder from '@/components/Placeholder'

export default function AdminQueuePage() {
  return <Placeholder title="Fila de Solicitações" />
}
```

```tsx
// src/pages/Admin/DocumentationCenters/index.tsx
import Placeholder from '@/components/Placeholder'

export default function AdminDocumentationCentersPage() {
  return <Placeholder title="Centros de Documentação" />
}
```

```tsx
// src/pages/Admin/Orthodontists/index.tsx
import Placeholder from '@/components/Placeholder'

export default function AdminOrthodontistsPage() {
  return <Placeholder title="Ortodontistas" />
}
```

```tsx
// src/pages/Admin/Reports/index.tsx
import Placeholder from '@/components/Placeholder'

export default function AdminReportsPage() {
  return <Placeholder title="Relatórios" />
}
```

```tsx
// src/pages/Admin/Settings/index.tsx
import Placeholder from '@/components/Placeholder'

export default function AdminSettingsPage() {
  return <Placeholder title="Configurações" />
}
```

- [ ] **Step 6: Verify the build compiles**

```bash
npm run build
```

Expected: exits 0.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: add Placeholder component and pages for every route"
```

---

### Task 13: Routes + `main.tsx` wiring (integration)

**Files:**
- Create: `src/routes/index.tsx`
- Modify: `src/main.tsx`
- Test: `src/routes/index.test.tsx`

**Interfaces:**
- Consumes: `ProtectedRoute`, `ROLE_HOME_PATH` (Task 9), `DefaultLayout` (Task 10), `LoginLayout` (Task 11), all page components (Task 12), `useAuth` (Task 7), `AuthProvider` (Task 7).
- Produces: default export `AppRoutes()` — the full route tree. This is the capstone deliverable proving the shell is fully navigable end-to-end.

- [ ] **Step 1: Write the failing integration test**

```tsx
// src/routes/index.test.tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import AppRoutes from './index'
import { useAuth } from '@/hooks/auth'
import type { Role } from '@/@types'

vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

function mockAuth(role: Role | null) {
  mockedUseAuth.mockReturnValue({
    user: role ? ({ uid: '1' } as never) : null,
    role,
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

describe('AppRoutes', () => {
  beforeEach(() => {
    mockedUseAuth.mockReset()
  })

  it('redirects unauthenticated visitors from a protected route to /login', () => {
    mockAuth(null)
    renderAt('/centro')
    expect(screen.getByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
  })

  it('renders the admin page and admin sidebar when authenticated as admin', () => {
    mockAuth('admin')
    renderAt('/admin/relatorios')
    expect(screen.getByRole('heading', { name: 'Relatórios' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Fila de Solicitações/ })).toBeInTheDocument()
  })

  it("redirects an orthodontist away from an admin route to their own home", () => {
    mockAuth('orthodontist')
    renderAt('/admin')
    expect(screen.getByRole('heading', { name: 'Meus Relatórios' })).toBeInTheDocument()
  })

  it('redirects the root path to the role home', () => {
    mockAuth('documentation_center')
    renderAt('/')
    expect(screen.getByRole('heading', { name: 'Visão Geral' })).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run it to confirm it fails**

```bash
npx vitest run src/routes/index.test.tsx
```

Expected: FAIL — `src/routes/index.tsx` does not exist.

- [ ] **Step 3: Implement `src/routes/index.tsx`**

```tsx
// src/routes/index.tsx
import { Routes, Route, Navigate } from 'react-router'
import { useAuth } from '@/hooks/auth'
import { ProtectedRoute, ROLE_HOME_PATH } from './ProtectedRoute'
import DefaultLayout from '@/layout/DefaultLayout'
import LoginLayout from '@/layout/LoginLayout'
import LoginPage from '@/pages/Login'
import SignUpPage from '@/pages/SignUp'
import CentroOverviewPage from '@/pages/Centro/Overview'
import CentroServiceOrdersPage from '@/pages/Centro/ServiceOrders'
import CentroOrthodontistsPage from '@/pages/Centro/Orthodontists'
import CentroBranchesPage from '@/pages/Centro/Branches'
import CentroSettingsPage from '@/pages/Centro/Settings'
import OrtoReportsPage from '@/pages/Orto/Reports'
import OrtoSettingsPage from '@/pages/Orto/Settings'
import AdminQueuePage from '@/pages/Admin/Queue'
import AdminDocumentationCentersPage from '@/pages/Admin/DocumentationCenters'
import AdminOrthodontistsPage from '@/pages/Admin/Orthodontists'
import AdminReportsPage from '@/pages/Admin/Reports'
import AdminSettingsPage from '@/pages/Admin/Settings'

function RootRedirect() {
  const { role, loading } = useAuth()
  if (loading) return null
  return <Navigate to={role ? ROLE_HOME_PATH[role] : '/login'} replace />
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />

      <Route element={<LoginLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/sign-up" element={<SignUpPage />} />
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['documentation_center']} />}>
        <Route element={<DefaultLayout />}>
          <Route path="/centro" element={<CentroOverviewPage />} />
          <Route path="/centro/ordens-de-servico" element={<CentroServiceOrdersPage />} />
          <Route path="/centro/ortodontistas" element={<CentroOrthodontistsPage />} />
          <Route path="/centro/filiais" element={<CentroBranchesPage />} />
          <Route path="/centro/configuracoes" element={<CentroSettingsPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['orthodontist']} />}>
        <Route element={<DefaultLayout />}>
          <Route path="/orto" element={<OrtoReportsPage />} />
          <Route path="/orto/configuracoes" element={<OrtoSettingsPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
        <Route element={<DefaultLayout />}>
          <Route path="/admin" element={<AdminQueuePage />} />
          <Route path="/admin/centros-de-documentacao" element={<AdminDocumentationCentersPage />} />
          <Route path="/admin/ortodontistas" element={<AdminOrthodontistsPage />} />
          <Route path="/admin/relatorios" element={<AdminReportsPage />} />
          <Route path="/admin/configuracoes" element={<AdminSettingsPage />} />
        </Route>
      </Route>
    </Routes>
  )
}
```

- [ ] **Step 4: Run the test to confirm it passes**

```bash
npx vitest run src/routes/index.test.tsx
```

Expected: PASS — all four cases succeed.

- [ ] **Step 5: Wire up `src/main.tsx`**

```tsx
// src/main.tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { AuthProvider } from '@/hooks/auth'
import AppRoutes from '@/routes'
import './index.css'

const queryClient = new QueryClient()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AppRoutes />
          <Toaster richColors position="top-right" />
        </AuthProvider>
      </QueryClientProvider>
    </BrowserRouter>
  </StrictMode>,
)
```

- [ ] **Step 6: Verify the full build compiles**

```bash
npm run build
```

Expected: exits 0.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: wire up AppRoutes and provider tree in main.tsx"
```

---

### Task 14: `client/api.ts` fetch wrapper

**Files:**
- Create: `src/client/api.ts`
- Test: `src/client/api.test.ts`

**Interfaces:**
- Consumes: `auth` from `@/config/firebase` (Task 5).
- Produces: `api<T>(path: string, options?: RequestInit): Promise<T>`, `class ApiError extends Error { status: number }`. Consumed by Task 15.

- [ ] **Step 1: Write the failing test**

```ts
// src/client/api.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { api, ApiError } from './api'

vi.mock('@/config/firebase', () => ({
  auth: { currentUser: null },
}))

import { auth } from '@/config/firebase'

describe('api', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    ;(auth as { currentUser: unknown }).currentUser = null
  })

  it('calls fetch against the configured base URL', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    )

    const result = await api<{ ok: boolean }>('/users')

    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3000/api/users',
      expect.objectContaining({ headers: expect.any(Headers) }),
    )
    expect(result).toEqual({ ok: true })
  })

  it('attaches the Authorization header when a user is signed in', async () => {
    ;(auth as { currentUser: unknown }).currentUser = {
      getIdToken: vi.fn().mockResolvedValue('token-123'),
    }
    vi.mocked(fetch).mockResolvedValue(new Response('{}', { status: 200 }))

    await api('/users')

    const [, options] = vi.mocked(fetch).mock.calls[0]
    const headers = options?.headers as Headers
    expect(headers.get('Authorization')).toBe('Bearer token-123')
  })

  it('throws an ApiError with the response status when the response is not ok', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('error', { status: 404 }))

    await expect(api('/users/1')).rejects.toBeInstanceOf(ApiError)
    await expect(api('/users/1')).rejects.toMatchObject({ status: 404 })
  })

  it('returns undefined for a 204 No Content response', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 204 }))

    const result = await api('/users/1')

    expect(result).toBeUndefined()
  })
})
```

- [ ] **Step 2: Run it to confirm it fails**

```bash
npx vitest run src/client/api.test.ts
```

Expected: FAIL — `api.ts` does not exist.

- [ ] **Step 3: Implement `api`**

```ts
// src/client/api.ts
import { auth } from '@/config/firebase'

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const baseURL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api'

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  headers.set('Content-Type', 'application/json')

  const token = await auth.currentUser?.getIdToken()
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(`${baseURL}${path}`, { ...options, headers })

  if (!response.ok) {
    throw new ApiError(response.status, `Request failed: ${response.status}`)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return response.json() as Promise<T>
}
```

- [ ] **Step 4: Run the test to confirm it passes**

```bash
npx vitest run src/client/api.test.ts
```

Expected: PASS — all four cases succeed.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add client/api.ts fetch wrapper"
```

---

### Task 15: `shared/api/Users` reference domain

**Files:**
- Create: `src/shared/api/Users/useUsersQuery.ts`
- Create: `src/shared/api/Users/useUserMutation.ts`
- Test: `src/shared/api/Users/useUsersQuery.test.tsx`, `src/shared/api/Users/useUserMutation.test.tsx`

**Interfaces:**
- Consumes: `api` from `@/client/api` (Task 14), `User` from `@/@types` (Task 4).
- Produces: `useUsersQuery(params?: { email?: string; cpf?: string })`, `useUserPreRegisterMutation()`. This is the reference pattern for all future `shared/api/<Domain>` folders (Task 16 leaves the others empty, pointing here).

- [ ] **Step 1: Write the failing test for `useUsersQuery`**

```tsx
// src/shared/api/Users/useUsersQuery.test.tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useUsersQuery } from './useUsersQuery'
import { api } from '@/client/api'
import type { User } from '@/@types'

vi.mock('@/client/api')

const mockedApi = vi.mocked(api)

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

describe('useUsersQuery', () => {
  beforeEach(() => {
    mockedApi.mockReset()
  })

  it('requests /users with the given query params and returns the result', async () => {
    const users: User[] = [
      { id: '1', email: 'a@b.com', cpf: '123', dateOfBirth: '2000-01-01', role: 'orthodontist', createdAt: 'x' },
    ]
    mockedApi.mockResolvedValue(users)

    const { result } = renderHook(() => useUsersQuery({ email: 'a@b.com' }), { wrapper: createWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(mockedApi).toHaveBeenCalledWith('/users?email=a%40b.com')
    expect(result.current.data).toEqual(users)
  })
})
```

- [ ] **Step 2: Run it to confirm it fails**

```bash
npx vitest run src/shared/api/Users/useUsersQuery.test.tsx
```

Expected: FAIL — `useUsersQuery.ts` does not exist.

- [ ] **Step 3: Implement `useUsersQuery`**

```ts
// src/shared/api/Users/useUsersQuery.ts
import { useQuery } from '@tanstack/react-query'
import { api } from '@/client/api'
import type { User } from '@/@types'

interface UseUsersQueryParams {
  email?: string
  cpf?: string
}

export function useUsersQuery(params: UseUsersQueryParams = {}) {
  return useQuery({
    queryKey: ['users', params],
    queryFn: () => {
      const searchParams = new URLSearchParams(params as Record<string, string>)
      return api<User[]>(`/users?${searchParams.toString()}`)
    },
  })
}
```

- [ ] **Step 4: Run the test to confirm it passes**

```bash
npx vitest run src/shared/api/Users/useUsersQuery.test.tsx
```

Expected: PASS.

- [ ] **Step 5: Write the failing test for `useUserPreRegisterMutation`**

```tsx
// src/shared/api/Users/useUserMutation.test.tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import { useUserPreRegisterMutation } from './useUserMutation'
import { api } from '@/client/api'

vi.mock('@/client/api')
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const mockedApi = vi.mocked(api)

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
  return { Wrapper, invalidateSpy }
}

describe('useUserPreRegisterMutation', () => {
  beforeEach(() => {
    mockedApi.mockReset()
    vi.mocked(toast.success).mockReset()
    vi.mocked(toast.error).mockReset()
  })

  it('posts to /users, invalidates the users query, and shows a success toast', async () => {
    mockedApi.mockResolvedValue({ id: '1' })
    const { Wrapper, invalidateSpy } = createWrapper()

    const { result } = renderHook(() => useUserPreRegisterMutation(), { wrapper: Wrapper })

    result.current.mutate({ email: 'a@b.com', dateOfBirth: '2000-01-01' })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(mockedApi).toHaveBeenCalledWith('/users', {
      method: 'POST',
      body: JSON.stringify({ email: 'a@b.com', dateOfBirth: '2000-01-01' }),
    })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['users'] })
    expect(toast.success).toHaveBeenCalled()
  })

  it('shows an error toast when the request fails', async () => {
    mockedApi.mockRejectedValue(new Error('failed'))
    const { Wrapper } = createWrapper()

    const { result } = renderHook(() => useUserPreRegisterMutation(), { wrapper: Wrapper })

    result.current.mutate({ email: 'a@b.com', dateOfBirth: '2000-01-01' })

    await waitFor(() => expect(result.current.isError).toBe(true))

    expect(toast.error).toHaveBeenCalled()
  })
})
```

- [ ] **Step 6: Run it to confirm it fails**

```bash
npx vitest run src/shared/api/Users/useUserMutation.test.tsx
```

Expected: FAIL — `useUserMutation.ts` does not exist.

- [ ] **Step 7: Implement `useUserPreRegisterMutation`**

```ts
// src/shared/api/Users/useUserMutation.ts
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api } from '@/client/api'
import type { User } from '@/@types'

interface PreRegisterUserInput {
  email: string
  dateOfBirth: string
}

export function useUserPreRegisterMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: PreRegisterUserInput) =>
      api<User>('/users', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      toast.success('Ortodontista pré-cadastrado com sucesso.')
    },
    onError: () => {
      toast.error('Não foi possível pré-cadastrar o ortodontista.')
    },
  })
}
```

- [ ] **Step 8: Run the test to confirm it passes**

```bash
npx vitest run src/shared/api/Users/useUserMutation.test.tsx
```

Expected: PASS — both cases succeed.

- [ ] **Step 9: Commit**

```bash
git add -A
git commit -m "feat: add shared/api/Users reference query and mutation hooks"
```

---

### Task 16: Remaining domain folders + final verification

**Files:**
- Create: `src/shared/api/DocumentationCenters/.gitkeep`, `src/shared/api/Branches/.gitkeep`, `src/shared/api/ServiceOrders/.gitkeep`

**Interfaces:**
- Consumes: nothing new.
- Produces: nothing new — this task closes out the folder skeleton from the design spec and gives the whole scaffold a final, full verification pass.

- [ ] **Step 1: Create the remaining empty domain folders**

```bash
mkdir -p src/shared/api/DocumentationCenters src/shared/api/Branches src/shared/api/ServiceOrders
touch src/shared/api/DocumentationCenters/.gitkeep src/shared/api/Branches/.gitkeep src/shared/api/ServiceOrders/.gitkeep
```

- [ ] **Step 2: Run the full verification suite**

```bash
npm run lint
npm run build
npm test
```

Expected: all three exit 0 — zero ESLint warnings, a clean TypeScript build, and every test across all 16 tasks passing.

- [ ] **Step 3: Manually smoke-test the dev server**

```bash
npm run dev
```

Open the printed local URL and confirm: `/` redirects to `/login` (no session yet), the login card renders with the Doctor/Ortho wordmark, and the dark-mode toggle (once you temporarily force a role in `useAuth` for a manual check, or via future real login) shows the sidebar with the right nav items per role. Stop the dev server (Ctrl+C) when done.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore: scaffold remaining shared/api domain folders"
```

---

## Plan Self-Review Notes

- **Spec coverage:** Section A (deps) → Task 1. Section B (structure/config/Tailwind/types) → Tasks 1, 3, 4. Section C (auth/roles) → Tasks 5, 7, 9, 8. Section D (routing/layouts/pages) → Tasks 8, 10, 11, 12, 13. Section E (API layer) → Tasks 14, 15, 16. Section F (testing) → Task 2. Section G (git) → commits embedded in every task (git init already done during brainstorming).
- **Type consistency:** `Role`, `NavItem`, `User`, the `useAuth()` return shape, and `ROLE_HOME_PATH` are defined once (Tasks 4, 7, 8, 9) and reused verbatim by every later task — checked across Tasks 9, 10, 13, 15.
- **No placeholders:** every step has concrete, runnable code; the only intentionally-empty items (`shared/api/DocumentationCenters` etc.) are `.gitkeep` folders explicitly called out as out-of-scope in the approved design spec, not deferred implementation detail.
