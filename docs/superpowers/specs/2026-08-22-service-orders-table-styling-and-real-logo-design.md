# Service Orders Table Styling & Real Logo/Icon

## Problem

Two cosmetic gaps, requested together:

1. The Service Orders table (used identically on Centro's, Admin's, and the Orthodontist's list pages) renders every status in the same flat gray pill regardless of value, and the OS number as plain mono text — the prototype ("Ordens de Serviço enviadas") shows status color-coded (gray for "Enviado", green for "Respondido") and the OS number as its own bordered chip.
2. The app's header, login page, and loading screen all show a hand-built CSS recreation of the Doctor Ortho logo (a gradient "D" square + two-tone "Doctor"/"Ortho" text, via the `Wordmark` component) instead of the real logo. The browser tab icon is a generic placeholder SVG, not the real product's icon.

## Goals

- Color-code the status badge (gray/"Enviado", green/"Respondido") and style the OS number as a distinct bordered chip, on all three Service Orders tables.
- Replace the CSS-recreated logo with the real logo image everywhere `Wordmark` is used.
- Replace the placeholder favicon with the real product's icon.

## Non-goals

- The prototype's "Não visualizado" badge — this depended on the `adminChanged` field, which was part of the old mocked `ServiceOrder` domain and was deleted entirely when this module moved onto the real backend (see CLAUDE.md's Service Order Flow status note). It has no equivalent in `RealServiceOrder` and isn't being reintroduced.
- The prototype's search box, status filter dropdown, and table subtitle — not requested; pagination (the other prototype element) already exists in the shared `Table` component from an earlier feature.
- The OS Detail page's plain-text status display — the request is scoped to the list tables; the detail page's "Dados da requisição" section is unchanged.
- Renaming the `Wordmark` component — its name still reasonably describes "the app's brand mark," and renaming would touch every call site for no functional gain.

## Design

### 1. Shared badge components

New file `src/components/ServiceOrderBadges.tsx`, exporting two small presentational components:

```tsx
export function ServiceOrderStatusBadge({ status }: { status: RealServiceOrderStatus }) {
  // rounded-full pill; gray for 'sent', green for 'answered'; label via getRealStatusLabel
}

export function ServiceOrderNumberBadge({ orderNumber }: { orderNumber: string }) {
  // rounded-md bordered chip, font-mono
}
```

Status colors (matching the existing badge's `rounded-full px-2 py-1 text-xs font-medium` base, which stays):
- `sent` ("Enviado"): `bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200` — unchanged from today.
- `answered` ("Respondido"): `bg-green-100 text-green-800 dark:bg-green-800 dark:text-green-200` — new.

OS number chip (distinct `rounded-md`, bordered, vs. the status pill's `rounded-full`, matching the prototype's visual difference between the two): `inline-flex items-center rounded-md border border-gray-200 bg-gray-50 px-2 py-1 font-mono text-xs font-medium text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300`.

### 2. Wire into the three list pages

`src/pages/Centro/ServiceOrders/index.tsx`, `src/pages/Admin/Queue/index.tsx`, and `src/pages/Orto/Reports/index.tsx` each replace their inline status `<span>` with `<ServiceOrderStatusBadge status={os.status} />` and their plain `os.orderNumber` cell with `<ServiceOrderNumberBadge orderNumber={os.orderNumber} />`. No test in any of these three pages queries by class name or wrapper element — all query by rendered text (`getByText('OS-2026-010')`, `getByText('Respondido')`, etc.), which the badges still render, so none of the existing table tests need changes.

### 3. Real logo

Copy `LogoDrOrtho.png` (811×308, transparent background — the asset the real product already uses in its own header/login) from the sibling `doctor-ortho` repo's `src/assets/` into this repo's `src/assets/LogoDrOrtho.png`.

`src/components/Wordmark.tsx` is rewritten to render that image instead of the gradient badge + two-tone text:

```tsx
import { cn } from '@/utils/cn'
import logo from '@/assets/LogoDrOrtho.png'

interface WordmarkProps {
  size?: 'sm' | 'lg'
  className?: string
}

const SIZES = { sm: 'h-8', lg: 'h-12' } as const

export default function Wordmark({ size = 'sm', className }: WordmarkProps) {
  return (
    <div className={cn('flex items-center', className)}>
      <img src={logo} alt="Doctor Ortho" className={cn('w-auto', SIZES[size])} />
    </div>
  )
}
```

Heights (`h-8` / `h-12`) match the current badge heights for `sm`/`lg`; width follows automatically from the image's own aspect ratio. The component's props (`size`, `className`) are unchanged, so its three call sites — `Navbar.tsx`, `LoginLayout.tsx`, `FullPageLoader.tsx` — need no changes.

The now-unused `--color-wordmark-doctor` / `--color-wordmark-ortho` custom properties in `src/index.css` (only ever consumed by the old `Wordmark` markup) are removed.

### 4. Favicon

Copy `doctorortho.jpeg` (the D-mark-only icon the real product already uses as its own favicon) from the sibling repo into `public/favicon.jpeg`. Update `index.html`:

```html
<link rel="icon" type="image/jpeg" href="/favicon.jpeg" />
```

Delete the now-unused `public/favicon.svg`.

## Testing

- New `src/components/ServiceOrderBadges.test.tsx`: `ServiceOrderStatusBadge` renders "Enviado"/"Respondido" with the right className per status; `ServiceOrderNumberBadge` renders the given order number.
- New `src/components/Wordmark.test.tsx`: renders an `<img>` with `alt="Doctor Ortho"`; `size="sm"` vs `size="lg"` produce different height classes.
- `src/layout/LoginLayout.test.tsx` currently asserts `screen.getByText('Doctor')` and `screen.getByText('Ortho')` — these no longer exist as separate text nodes once `Wordmark` renders a single image, so this test updates to assert `screen.getByAltText('Doctor Ortho')` instead.
- `src/components/FullPageLoader.test.tsx` and `src/layout/DefaultLayout/Navbar.test.tsx` don't assert on `Wordmark`'s internals today and need no changes.
- The three Service Orders table test suites (`Centro/ServiceOrders`, `Admin/Queue`, `Orto/Reports`) need no changes — confirmed all their relevant assertions query by rendered text, not markup structure.
