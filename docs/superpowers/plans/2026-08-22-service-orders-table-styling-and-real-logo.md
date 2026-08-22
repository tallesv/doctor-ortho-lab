# Service Orders Table Styling & Real Logo/Icon Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Color-code the Service Orders status badge and style the OS number as a chip on all three list tables, and replace the CSS-recreated logo (header/login/loader) and placeholder favicon with the real Doctor Ortho brand assets.

**Architecture:** Two small, independent presentational components (`ServiceOrderStatusBadge`, `ServiceOrderNumberBadge`) replace inline JSX duplicated across three list pages. The existing `Wordmark` component's public API (`size`, `className` props, three call sites) is unchanged — only its internal markup swaps from a CSS gradient recreation to a real `<img>`. Two brand-asset files are copied in from the sibling `doctor-ortho` repo, which already uses them in production.

**Tech Stack:** React 19, TypeScript (strict), Tailwind v4, Vitest + Testing Library.

## Global Constraints

- Status badge colors: `sent` ("Enviado") stays `bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200` (unchanged from today); `answered` ("Respondido") is new: `bg-green-100 text-green-800 dark:bg-green-800 dark:text-green-200`. Both keep the shared base `rounded-full px-2 py-1 text-xs font-medium`.
- OS number chip: `inline-flex items-center rounded-md border border-gray-200 bg-gray-50 px-2 py-1 font-mono text-xs font-medium text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300` — deliberately `rounded-md` (not `rounded-full`, to look visually distinct from the status pill), matching the prototype screenshot.
- Not in scope: the prototype's "Não visualizado" badge (depended on the deleted mocked-only `adminChanged` field — has no equivalent in `RealServiceOrder`), search box, status filter dropdown, table subtitle, and the OS Detail page's status text.
- Real logo source: `/Users/tallesv/Documents/Development/doctor-ortho/src/assets/LogoDrOrtho.png` (811×308, transparent background). Real favicon source: `/Users/tallesv/Documents/Development/doctor-ortho/src/assets/doctorortho.jpeg` (D-mark only). Both already used in that exact role by the real product.
- `Wordmark`'s public props (`size?: 'sm' | 'lg'`, `className?: string`) and its three call sites (`Navbar.tsx`, `LoginLayout.tsx`, `FullPageLoader.tsx`) do not change.
- Full spec: `docs/superpowers/specs/2026-08-22-service-orders-table-styling-and-real-logo-design.md`.

---

### Task 1: Service Order status/OS-number badges — build and wire into all three tables

**Files:**
- Create: `src/components/ServiceOrderBadges.tsx`
- Test: `src/components/ServiceOrderBadges.test.tsx`
- Modify: `src/pages/Centro/ServiceOrders/index.tsx`
- Modify: `src/pages/Admin/Queue/index.tsx`
- Modify: `src/pages/Orto/Reports/index.tsx`

**Interfaces:**
- Produces: `ServiceOrderStatusBadge({ status: RealServiceOrderStatus })` and `ServiceOrderNumberBadge({ orderNumber: string })`, both default-exported... actually **named** exports (not default) from `src/components/ServiceOrderBadges.tsx`, consumed by the three list pages.

- [ ] **Step 1: Write the failing test**

Create `src/components/ServiceOrderBadges.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ServiceOrderStatusBadge, ServiceOrderNumberBadge } from './ServiceOrderBadges'

describe('ServiceOrderStatusBadge', () => {
  it('renders the Enviado label with the gray status classes for sent', () => {
    render(<ServiceOrderStatusBadge status="sent" />)

    const badge = screen.getByText('Enviado')
    expect(badge).toHaveClass('bg-gray-100', 'text-gray-700')
  })

  it('renders the Respondido label with the green status classes for answered', () => {
    render(<ServiceOrderStatusBadge status="answered" />)

    const badge = screen.getByText('Respondido')
    expect(badge).toHaveClass('bg-green-100', 'text-green-800')
  })
})

describe('ServiceOrderNumberBadge', () => {
  it('renders the order number as a bordered chip', () => {
    render(<ServiceOrderNumberBadge orderNumber="OS-2026-010" />)

    const badge = screen.getByText('OS-2026-010')
    expect(badge).toHaveClass('font-mono', 'rounded-md', 'border')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/ServiceOrderBadges.test.tsx`
Expected: FAIL — `./ServiceOrderBadges` does not exist.

- [ ] **Step 3: Implement the badge components**

Create `src/components/ServiceOrderBadges.tsx`:

```tsx
import type { RealServiceOrderStatus } from '@/@types'
import { getRealStatusLabel } from '@/utils/realServiceOrderStatus'
import { cn } from '@/utils/cn'

const STATUS_BADGE_CLASSNAME: Record<RealServiceOrderStatus, string> = {
  sent: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200',
  answered: 'bg-green-100 text-green-800 dark:bg-green-800 dark:text-green-200',
}

interface ServiceOrderStatusBadgeProps {
  status: RealServiceOrderStatus
}

export function ServiceOrderStatusBadge({ status }: ServiceOrderStatusBadgeProps) {
  return (
    <span
      className={cn('rounded-full px-2 py-1 text-xs font-medium', STATUS_BADGE_CLASSNAME[status])}
    >
      {getRealStatusLabel(status)}
    </span>
  )
}

interface ServiceOrderNumberBadgeProps {
  orderNumber: string
}

export function ServiceOrderNumberBadge({ orderNumber }: ServiceOrderNumberBadgeProps) {
  return (
    <span className="inline-flex items-center rounded-md border border-gray-200 bg-gray-50 px-2 py-1 font-mono text-xs font-medium text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300">
      {orderNumber}
    </span>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/ServiceOrderBadges.test.tsx`
Expected: PASS (3 tests).

- [ ] **Step 5: Wire the badges into `Centro/ServiceOrders/index.tsx`**

In `src/pages/Centro/ServiceOrders/index.tsx`:

Remove the now-unused import (the badge component calls `getRealStatusLabel` internally, so this page no longer needs it directly — leaving it would fail the `noUnusedLocals` typecheck):

```ts
import { getRealStatusLabel } from '@/utils/realServiceOrderStatus'
```

Add:

```ts
import { ServiceOrderStatusBadge, ServiceOrderNumberBadge } from '@/components/ServiceOrderBadges'
```

Replace the "Ordem de Serviço" column:

```tsx
          {
            header: 'Ordem de Serviço',
            cell: (os) => os.orderNumber,
            cellClassName: 'font-mono text-gray-900 dark:text-gray-100',
          },
```

with:

```tsx
          {
            header: 'Ordem de Serviço',
            cell: (os) => <ServiceOrderNumberBadge orderNumber={os.orderNumber} />,
          },
```

Replace the "Status" column:

```tsx
          {
            header: 'Status',
            cell: (os) => (
              <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                {getRealStatusLabel(os.status)}
              </span>
            ),
          },
```

with:

```tsx
          {
            header: 'Status',
            cell: (os) => <ServiceOrderStatusBadge status={os.status} />,
          },
```

- [ ] **Step 6: Wire the badges into `Admin/Queue/index.tsx`**

In `src/pages/Admin/Queue/index.tsx`, remove:

```ts
import { getRealStatusLabel } from '@/utils/realServiceOrderStatus'
```

Add:

```ts
import { ServiceOrderStatusBadge, ServiceOrderNumberBadge } from '@/components/ServiceOrderBadges'
```

Replace:

```tsx
          {
            header: 'Ordem de Serviço',
            cell: (os) => os.orderNumber,
            cellClassName: 'font-mono text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Status',
            cell: (os) => (
              <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                {getRealStatusLabel(os.status)}
              </span>
            ),
          },
```

with:

```tsx
          {
            header: 'Ordem de Serviço',
            cell: (os) => <ServiceOrderNumberBadge orderNumber={os.orderNumber} />,
          },
          {
            header: 'Status',
            cell: (os) => <ServiceOrderStatusBadge status={os.status} />,
          },
```

- [ ] **Step 7: Wire the badges into `Orto/Reports/index.tsx`**

In `src/pages/Orto/Reports/index.tsx`, remove:

```ts
import { getRealStatusLabel } from '@/utils/realServiceOrderStatus'
```

Add:

```ts
import { ServiceOrderStatusBadge, ServiceOrderNumberBadge } from '@/components/ServiceOrderBadges'
```

Replace:

```tsx
          {
            header: 'Ordem de Serviço',
            cell: (os) => os.orderNumber,
            cellClassName: 'font-mono text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Recebido em',
            cell: (os) => formatDateOnly(os.requestDate),
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Status',
            cell: (os) => (
              <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                {getRealStatusLabel(os.status)}
              </span>
            ),
          },
```

with:

```tsx
          {
            header: 'Ordem de Serviço',
            cell: (os) => <ServiceOrderNumberBadge orderNumber={os.orderNumber} />,
          },
          {
            header: 'Recebido em',
            cell: (os) => formatDateOnly(os.requestDate),
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: 'Status',
            cell: (os) => <ServiceOrderStatusBadge status={os.status} />,
          },
```

- [ ] **Step 8: Run the affected page tests to confirm nothing broke**

Run: `npx vitest run src/components/ServiceOrderBadges.test.tsx src/pages/Centro/ServiceOrders/index.test.tsx src/pages/Admin/Queue/index.test.tsx src/pages/Orto/Reports/index.test.tsx`
Expected: PASS, all files — every existing assertion in the three page test files queries by rendered text (`getByText('OS-2026-010')`, `getByText('Respondido')`, `getByText('Enviado')`, etc.), which the new badge components still render, so no test in these three files should need any edits. If any fails, do not change the test's intent to make it pass — investigate why the badge isn't rendering the expected text first.

- [ ] **Step 9: Commit**

```bash
git add src/components/ServiceOrderBadges.tsx src/components/ServiceOrderBadges.test.tsx src/pages/Centro/ServiceOrders/index.tsx src/pages/Admin/Queue/index.tsx src/pages/Orto/Reports/index.tsx
git commit -m "feat: color-code service order status and style OS number as a chip"
```

---

### Task 2: Real logo and favicon

**Files:**
- Create: `src/assets/LogoDrOrtho.png` (copied)
- Create: `public/favicon.jpeg` (copied)
- Delete: `public/favicon.svg`
- Modify: `src/components/Wordmark.tsx`
- Test: `src/components/Wordmark.test.tsx` (new)
- Modify: `src/index.css`
- Modify: `src/layout/LoginLayout.test.tsx`
- Modify: `index.html`

**Interfaces:**
- `Wordmark`'s props and call sites are unchanged (see Global Constraints) — this task only touches `Wordmark.tsx` itself, its own new test file, and the one existing test (`LoginLayout.test.tsx`) that asserted on its old internal text content.

- [ ] **Step 1: Copy the real logo and favicon assets from the sibling repo**

```bash
mkdir -p src/assets
cp /Users/tallesv/Documents/Development/doctor-ortho/src/assets/LogoDrOrtho.png src/assets/LogoDrOrtho.png
cp /Users/tallesv/Documents/Development/doctor-ortho/src/assets/doctorortho.jpeg public/favicon.jpeg
```

- [ ] **Step 2: Write the failing test for `Wordmark`**

Create `src/components/Wordmark.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import Wordmark from './Wordmark'

describe('Wordmark', () => {
  it('renders the real logo image with the Doctor Ortho alt text', () => {
    render(<Wordmark />)

    expect(screen.getByAltText('Doctor Ortho')).toBeInTheDocument()
  })

  it('renders a smaller image for size="sm" than for size="lg"', () => {
    const { unmount } = render(<Wordmark size="sm" />)
    expect(screen.getByAltText('Doctor Ortho')).toHaveClass('h-8')
    unmount()

    render(<Wordmark size="lg" />)
    expect(screen.getByAltText('Doctor Ortho')).toHaveClass('h-12')
  })
})
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/components/Wordmark.test.tsx`
Expected: FAIL — the current `Wordmark` renders a gradient badge + text spans, not an `<img>` with alt text "Doctor Ortho".

- [ ] **Step 4: Rewrite `Wordmark`**

Replace the full contents of `src/components/Wordmark.tsx`:

```tsx
import { cn } from '@/utils/cn'
import logo from '@/assets/LogoDrOrtho.png'

interface WordmarkProps {
  /** `sm` for the navbar, `lg` for the auth card and loading screen. */
  size?: 'sm' | 'lg'
  /** Extra classes for the outer container (layout only, e.g. `flex-col`). */
  className?: string
}

const SIZES = { sm: 'h-8', lg: 'h-12' } as const

/** Doctor Ortho brand lockup: the real logo image, sized by height. */
export default function Wordmark({ size = 'sm', className }: WordmarkProps) {
  return (
    <div className={cn('flex items-center', className)}>
      <img src={logo} alt="Doctor Ortho" className={cn('w-auto', SIZES[size])} />
    </div>
  )
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run src/components/Wordmark.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 6: Remove the now-unused wordmark color tokens**

In `src/index.css`, remove these two lines from the `@theme` block (they were only ever consumed by the old `Wordmark` markup just replaced in Step 4):

```css
  --color-wordmark-doctor: #2563eb;
  --color-wordmark-ortho: #0ea5e9;
```

- [ ] **Step 7: Update `LoginLayout.test.tsx`**

In `src/layout/LoginLayout.test.tsx`, replace:

```tsx
    expect(screen.getByText('Doctor')).toBeInTheDocument()
    expect(screen.getByText('Ortho')).toBeInTheDocument()
```

with:

```tsx
    expect(screen.getByAltText('Doctor Ortho')).toBeInTheDocument()
```

- [ ] **Step 8: Run the full affected-file test set**

Run: `npx vitest run src/components/Wordmark.test.tsx src/layout/LoginLayout.test.tsx src/layout/DefaultLayout/Navbar.test.tsx src/components/FullPageLoader.test.tsx`
Expected: PASS, all files.

- [ ] **Step 9: Swap the favicon**

In `index.html`, replace:

```html
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
```

with:

```html
    <link rel="icon" type="image/jpeg" href="/favicon.jpeg" />
```

Then delete the now-unused SVG:

```bash
rm public/favicon.svg
```

- [ ] **Step 10: Full verification**

Run the whole suite, lint, and typecheck to confirm nothing else broke:

```bash
npx vitest run
npm run lint
npx tsc -p tsconfig.app.json
```

Expected: all green.

- [ ] **Step 11: Commit**

```bash
git add src/assets/LogoDrOrtho.png public/favicon.jpeg public/favicon.svg src/components/Wordmark.tsx src/components/Wordmark.test.tsx src/index.css src/layout/LoginLayout.test.tsx index.html
git commit -m "feat: use the real Doctor Ortho logo and favicon"
```

Note: `public/favicon.svg` is deleted in this commit — `git add` on a deleted path stages the deletion.
