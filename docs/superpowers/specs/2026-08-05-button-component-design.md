# `Button` Component — Design

## Context

Every primary call-to-action button in the app (`+ Filial`, `Salvar`, `Enviar`, `Enviar Relatórios`) currently repeats the same inline Tailwind className string, hand-copied across four files. This was flagged as a deferred "extraction candidate" in the final whole-branch review of both the Branches feature and the Service Order flow feature. Separately, the user noticed these buttons don't show a pointer cursor on hover — a real bug: native `<button>` elements default to `cursor: default` in browsers (only links get `cursor: pointer` by default), and nothing in the current markup overrides that.

This spec covers extracting a reusable `Button` component that fixes the cursor bug and consolidates the four existing `<button>` call sites, following the same `forwardRef` pattern already established by `Input` and used throughout the codebase.

**Out of scope:** the "+ Nova Ordem de Serviço" action on the Service Orders list, which is styled identically but is a react-router `Link` (navigation), not a `button` (action) — mixing button/link semantics into one polymorphic component isn't worth the complexity for a single current use. Also out of scope: a `variant` prop (nothing needs a second style today), and the icon-only Navbar/Modal-close buttons (different shape — no background, icon-only, `aria-label` instead of visible text).

## Component

**File:** `src/components/Button.tsx`

```tsx
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  isLoading?: boolean
}
```

A `forwardRef<HTMLButtonElement, ButtonProps>`, matching `Input`'s existing pattern in this codebase.

**Styling** (fixes both current bugs):
```
rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white
hover:bg-sky-600 cursor-pointer
disabled:cursor-not-allowed disabled:opacity-50
```

**Loading state:** `isLoading` sets `disabled` on the underlying `<button>` (in addition to any caller-supplied `disabled`) and renders a small spinning icon (`Loader2` from `lucide-react`, `animate-spin`) before `children`. It does **not** swap the label text — callers keep writing `{isPending ? 'Salvando...' : 'Salvar'}` themselves, since only they know the correct pt-BR verb for their action. Button only owns the disabled + spinner mechanics, not the copy.

## Migration

Four existing `<button>` call sites switch to `<Button isLoading={isPending}>`, dropping their inline `className` and manual `disabled={isPending}`:

- `src/pages/Centro/Branches/index.tsx` — "+ Filial" (no loading state — this button just opens a modal, doesn't submit anything, so `isLoading` isn't used here)
- `src/pages/Centro/Branches/NewBranchModal.tsx` — "Salvar"
- `src/pages/Centro/ServiceOrders/Nova/index.tsx` — "Enviar"
- `src/pages/ServiceOrders/Detail/index.tsx` — "Enviar Relatórios"

`NewBranchModal.tsx`'s current button carries a stray `mt-2` layout margin (external spacing that shouldn't live inside a reusable button's own styling). It moves to the surrounding form's spacing instead — the form already uses `flex flex-col gap-4`, so the button just becomes another flex child and the explicit margin is dropped.

## Testing

TDD, following this codebase's established component-testing pattern (see `Modal.test.tsx`/`Input.test.tsx`): renders children, forwards a ref, applies `cursor-pointer`/`disabled:cursor-not-allowed` classes, shows the spinner and sets `disabled` when `isLoading` is true, and does not show the spinner when `isLoading` is false/omitted. The four migrated pages keep their existing test coverage — since `Button` renders a real `<button>` with the same accessible role/name, no existing test assertion (`getByRole('button', { name: '...' })`) needs to change.
