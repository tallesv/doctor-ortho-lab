# Button Component Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a reusable `Button` component that fixes the missing `cursor-pointer` on hover, and migrate the four existing ad-hoc primary-button call sites to use it.

**Architecture:** A single `forwardRef<HTMLButtonElement, ButtonProps>` component in `src/components/Button.tsx`, matching the existing `Input`/`Modal` primitive pattern. `isLoading` auto-disables the button and renders a small spinner; callers keep controlling their own label text. Four existing pages swap their inline `<button className="...">` for `<Button isLoading={...}>`.

**Tech Stack:** React 19, TypeScript, Tailwind CSS v4, `lucide-react` (already installed), Vitest + React Testing Library.

## Global Constraints

- Path alias `@/` maps to `src/`.
- All UI-facing text is Brazilian Portuguese (pt-BR) — unaffected here since `Button` takes no copy of its own, callers keep supplying their own labels.
- Tailwind CSS v4 only — no UI component library.
- `npm run lint` must pass with zero warnings.
- TDD: a failing test is written before the implementation.
- `isLoading` does not swap the button's label text — that stays the caller's responsibility (they already know the correct pt-BR verb for their action).
- Out of scope: the Link-styled "+ Nova Ordem de Serviço" CTA, a `variant` prop, and the icon-only Navbar/Modal-close buttons.
- Commit after the task.

---

## File Structure Overview

```
src/
  components/
    Button.tsx                                   # new reusable primary button
    Button.test.tsx                               # TDD tests
  pages/Centro/Branches/
    index.tsx                                     # "+ Filial" migrated
    NewBranchModal.tsx                             # "Salvar" migrated
  pages/Centro/ServiceOrders/Nova/
    index.tsx                                      # "Enviar" migrated
  pages/ServiceOrders/Detail/
    index.tsx                                      # "Enviar Relatórios" migrated
```

---

### Task 1: `Button` component + migrate the 4 existing call sites

**Files:**
- Create: `src/components/Button.tsx`
- Test: `src/components/Button.test.tsx`
- Modify: `src/pages/Centro/Branches/index.tsx`
- Modify: `src/pages/Centro/Branches/NewBranchModal.tsx`
- Modify: `src/pages/Centro/ServiceOrders/Nova/index.tsx`
- Modify: `src/pages/ServiceOrders/Detail/index.tsx`

**Interfaces:**
- Produces: default export `Button`, a `forwardRef<HTMLButtonElement, ButtonProps>` where `ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>` plus an optional `isLoading?: boolean`. Renders a real `<button>` with the same accessible role/name callers already use — no existing test assertion in the 4 migrated files needs to change (they all query by `getByRole('button', { name: '...' })`, never by className).

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/Button.test.tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import Button from './Button'

describe('Button', () => {
  it('renders its children', () => {
    render(<Button>Salvar</Button>)
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeInTheDocument()
  })

  it('forwards a ref to the underlying button element', () => {
    const ref = vi.fn()
    render(<Button ref={ref}>Salvar</Button>)
    expect(ref).toHaveBeenCalledWith(expect.any(HTMLButtonElement))
  })

  it('applies the pointer cursor when enabled', () => {
    render(<Button>Salvar</Button>)
    expect(screen.getByRole('button', { name: 'Salvar' })).toHaveClass('cursor-pointer')
  })

  it('applies a not-allowed cursor and disables the button when disabled', () => {
    render(<Button disabled>Salvar</Button>)
    const button = screen.getByRole('button', { name: 'Salvar' })
    expect(button).toBeDisabled()
    expect(button).toHaveClass('disabled:cursor-not-allowed')
  })

  it('disables the button and shows a spinner when isLoading is true', () => {
    render(<Button isLoading>Salvando...</Button>)
    const button = screen.getByRole('button', { name: 'Salvando...' })
    expect(button).toBeDisabled()
    expect(button.querySelector('svg')).toBeInTheDocument()
  })

  it('does not show a spinner when isLoading is false or omitted', () => {
    render(<Button>Salvar</Button>)
    const button = screen.getByRole('button', { name: 'Salvar' })
    expect(button.querySelector('svg')).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run it to confirm it fails**

```bash
npx vitest run src/components/Button.test.tsx
```

Expected: FAIL — `Button.tsx` does not exist.

- [ ] **Step 3: Implement `Button`**

```tsx
// src/components/Button.tsx
import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '@/utils/cn'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  isLoading?: boolean
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { isLoading, disabled, className, children, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={isLoading || disabled}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white cursor-pointer hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    >
      {isLoading && <Loader2 size={16} className="animate-spin" />}
      {children}
    </button>
  )
})

export default Button
```

- [ ] **Step 4: Run the test to confirm it passes**

```bash
npx vitest run src/components/Button.test.tsx
```

Expected: PASS — all 6 cases succeed.

- [ ] **Step 5: Migrate `src/pages/Centro/Branches/index.tsx`**

Add the import:

```tsx
import Button from '@/components/Button'
```

Replace:

```tsx
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600"
        >
          + Filial
        </button>
```

with:

```tsx
        <Button type="button" onClick={() => setModalOpen(true)}>
          + Filial
        </Button>
```

(No `isLoading` here — this button only opens a modal, it doesn't submit anything.)

- [ ] **Step 6: Migrate `src/pages/Centro/Branches/NewBranchModal.tsx`**

Add the import:

```tsx
import Button from '@/components/Button'
```

Replace the form's closing button and its wrapper — currently:

```tsx
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <Input label="Nome da filial" {...register('name')} error={errors.name?.message} />
        <Input label="Cidade" {...register('city')} error={errors.city?.message} />
        <Input label="Estado" {...register('state')} error={errors.state?.message} />
        <button
          type="submit"
          disabled={isPending}
          className="mt-2 rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600 disabled:opacity-50"
        >
          {isPending ? 'Salvando...' : 'Salvar'}
        </button>
      </form>
```

with:

```tsx
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <Input label="Nome da filial" {...register('name')} error={errors.name?.message} />
        <Input label="Cidade" {...register('city')} error={errors.city?.message} />
        <Input label="Estado" {...register('state')} error={errors.state?.message} />
        <Button type="submit" isLoading={isPending} className="mt-2">
          {isPending ? 'Salvando...' : 'Salvar'}
        </Button>
      </form>
```

(The `mt-2` layout spacing moves onto `Button`'s `className` prop rather than being baked into `Button` itself — it's this specific form's spacing need, not a property of the button. `Button`'s own `cn()` call appends any caller `className` after its base classes, so `mt-2` is additive here, not a replacement.)

- [ ] **Step 7: Migrate `src/pages/Centro/ServiceOrders/Nova/index.tsx`**

Add the import alongside the existing ones:

```tsx
import Button from '@/components/Button'
```

This file currently has a duplicated 3-line comment (copy-pasted twice back to back) directly above the credits-check paragraph — remove the duplicate while you're in this section. Currently:

```tsx
        {/* Only claim "no credits" once the branch list has actually resolved —
            `branches` is undefined on first render, which would otherwise show a
            false zero-balance error during the loading window. */}
        {/* Only claim "no credits" once the branch list has actually resolved —
            `branches` is undefined on first render, which would otherwise show a
            false zero-balance error during the loading window. */}
        {!isLoadingBranches && !hasCredits && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Sem créditos disponíveis nesta filial.
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="submit"
            disabled={!hasCredits || isPending}
            className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600 disabled:opacity-50"
          >
            {isPending ? 'Enviando...' : 'Enviar'}
          </button>
        </div>
```

Replace with:

```tsx
        {/* Only claim "no credits" once the branch list has actually resolved —
            `branches` is undefined on first render, which would otherwise show a
            false zero-balance error during the loading window. */}
        {!isLoadingBranches && !hasCredits && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Sem créditos disponíveis nesta filial.
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button type="submit" disabled={!hasCredits} isLoading={isPending}>
            {isPending ? 'Enviando...' : 'Enviar'}
          </Button>
        </div>
```

(`disabled={!hasCredits}` is passed separately from `isLoading={isPending}` — `Button` disables on `isLoading || disabled`, so the credit gate and the in-flight-submission gate both still work exactly as before.)

- [ ] **Step 8: Migrate `src/pages/ServiceOrders/Detail/index.tsx`**

Add the import alongside the existing ones:

```tsx
import Button from '@/components/Button'
```

Inside `AdminReportSection`, replace:

```tsx
      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleSend}
          disabled={!canSend || isPending}
          className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600 disabled:opacity-50"
        >
          {isPending ? 'Enviando...' : 'Enviar Relatórios'}
        </button>
      </div>
```

with:

```tsx
      <div className="flex justify-end">
        <Button type="button" onClick={handleSend} disabled={!canSend} isLoading={isPending}>
          {isPending ? 'Enviando...' : 'Enviar Relatórios'}
        </Button>
      </div>
```

- [ ] **Step 9: Run the full verification suite**

```bash
npm run lint
npm run build
npm test
```

Expected: all three exit 0 — zero ESLint warnings, a clean TypeScript build, and every pre-existing test in the 4 migrated files' test suites still passing (they query by accessible role/name, not className, so the migration shouldn't change any assertion's outcome) plus the 6 new `Button` tests.

- [ ] **Step 10: Commit**

```bash
git add -A
git commit -m "feat: add reusable Button component and migrate existing buttons"
```

---

## Plan Self-Review Notes

- **Spec coverage:** the component API, styling (cursor fix + disabled cursor), loading state, and all 4 migration sites from the spec are covered by this single task. The spec's "out of scope" items (Link CTA, `variant` prop, icon-only buttons) are correctly left untouched — no task references them.
- **Type consistency:** `ButtonProps`'s `isLoading?: boolean` is used identically across all 4 call sites (`isLoading={isPending}`), and every migrated site's `disabled` prop (when it has one beyond the loading state) is passed separately, relying on `Button`'s own `disabled={isLoading || disabled}` internal combination rather than each caller re-deriving that OR themselves.
- **Bonus cleanup:** Step 7 also removes a duplicated comment block in `Nova/index.tsx` that was parked as a Minor finding in the Service Order flow's final review — fixed here since Step 7 already touches that exact code.
