# Orthodontist Report Upload Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the orthodontist role upload/replace/cancel report files on their own service orders, with the exact same behavior admin already has, by widening access to the existing (renamed) editable report section.

**Architecture:** `src/pages/ServiceOrders/RealDetail/AdminReportSection.tsx` and `AdminReportFileSlot.tsx` are renamed to role-neutral names (`EditableReportSection.tsx`, `EditableReportFileSlot.tsx`) with no behavior change, then `RealDetail/index.tsx`'s role branch is widened from `role === 'admin'` to `role === 'admin' || role === 'orthodontist'`. The upload/update/delete logic underneath is already role-agnostic, so no other code changes are needed.

**Tech Stack:** React, TypeScript, Vitest, @testing-library/react, MSW (for `index.test.tsx`).

## Global Constraints

- `documentation_center` must keep seeing the existing read-only `ReportSection` — no change to its behavior.
- No new API endpoints, hooks, or access-control logic — reuse what exists.
- Spec: `docs/superpowers/specs/2026-08-23-orthodontist-report-upload-design.md`

---

### Task 1: Rename `AdminReportFileSlot` to `EditableReportFileSlot`

**Files:**
- Rename: `src/pages/ServiceOrders/RealDetail/AdminReportFileSlot.tsx` → `EditableReportFileSlot.tsx`
- Rename: `src/pages/ServiceOrders/RealDetail/AdminReportFileSlot.test.tsx` → `EditableReportFileSlot.test.tsx`

**Interfaces:**
- Produces: `export default function EditableReportFileSlot({ label, url, onSend }: EditableReportFileSlotProps)` — same props shape as before (`label: string`, `url: string | null`, `onSend: (file: File) => Promise<void>`). Task 2 imports this.

- [ ] **Step 1: Rename the files with git mv (preserves history)**

```bash
git mv src/pages/ServiceOrders/RealDetail/AdminReportFileSlot.tsx src/pages/ServiceOrders/RealDetail/EditableReportFileSlot.tsx
git mv src/pages/ServiceOrders/RealDetail/AdminReportFileSlot.test.tsx src/pages/ServiceOrders/RealDetail/EditableReportFileSlot.test.tsx
```

- [ ] **Step 2: Rename the identifiers inside both files**

```bash
sed -i '' 's/AdminReportFileSlot/EditableReportFileSlot/g' src/pages/ServiceOrders/RealDetail/EditableReportFileSlot.tsx
sed -i '' 's/AdminReportFileSlot/EditableReportFileSlot/g' src/pages/ServiceOrders/RealDetail/EditableReportFileSlot.test.tsx
```

This replaces: the `EditableReportFileSlotProps` interface name, the `EditableReportFileSlot` function/export name in the component file; the import statement, the `describe('EditableReportFileSlot', ...)` block name, and all six JSX usages (`<EditableReportFileSlot ... />`) in the test file. No other text in either file contains the string `AdminReportFileSlot`, so this is a safe global replace.

- [ ] **Step 3: Verify the replacement left no stray references**

```bash
grep -n "AdminReportFileSlot" src/pages/ServiceOrders/RealDetail/EditableReportFileSlot.tsx src/pages/ServiceOrders/RealDetail/EditableReportFileSlot.test.tsx
```

Expected: no output (both `grep` calls return nothing / exit code 1).

- [ ] **Step 4: Run the renamed test file**

```bash
npx vitest run src/pages/ServiceOrders/RealDetail/EditableReportFileSlot.test.tsx
```

Expected: all 6 tests pass.

- [ ] **Step 5: Commit**

```bash
git add -A src/pages/ServiceOrders/RealDetail/EditableReportFileSlot.tsx src/pages/ServiceOrders/RealDetail/EditableReportFileSlot.test.tsx
git status  # confirm the old Admin* filenames are gone and the new Editable* ones are staged
git commit -m "refactor: rename AdminReportFileSlot to EditableReportFileSlot"
```

---

### Task 2: Rename `AdminReportSection` to `EditableReportSection`

**Files:**
- Rename: `src/pages/ServiceOrders/RealDetail/AdminReportSection.tsx` → `EditableReportSection.tsx`
- Rename: `src/pages/ServiceOrders/RealDetail/AdminReportSection.test.tsx` → `EditableReportSection.test.tsx`

**Interfaces:**
- Consumes: `EditableReportFileSlot` component from `./EditableReportFileSlot` (Task 1).
- Produces: `export default function EditableReportSection({ os }: EditableReportSectionProps)` where `EditableReportSectionProps = { os: RealServiceOrder }`. Task 3 imports and renders this for both `admin` and `orthodontist`.

- [ ] **Step 1: Rename the files with git mv**

```bash
git mv src/pages/ServiceOrders/RealDetail/AdminReportSection.tsx src/pages/ServiceOrders/RealDetail/EditableReportSection.tsx
git mv src/pages/ServiceOrders/RealDetail/AdminReportSection.test.tsx src/pages/ServiceOrders/RealDetail/EditableReportSection.test.tsx
```

- [ ] **Step 2: Rename both identifiers inside both files**

```bash
sed -i '' 's/AdminReportSection/EditableReportSection/g; s/AdminReportFileSlot/EditableReportFileSlot/g' src/pages/ServiceOrders/RealDetail/EditableReportSection.tsx
sed -i '' 's/AdminReportSection/EditableReportSection/g' src/pages/ServiceOrders/RealDetail/EditableReportSection.test.tsx
```

In `EditableReportSection.tsx` this renames: the `EditableReportSectionProps` interface, the `EditableReportSection` function/export, the import path `./EditableReportFileSlot`, and the `<EditableReportFileSlot ... />` JSX usage. In the test file it renames: the import, the `describe('EditableReportSection', ...)` block, and every `<EditableReportSection os={os} />` render call — the test file never references `AdminReportFileSlot` directly, so only one substitution is needed there.

- [ ] **Step 3: Verify no stray references remain**

```bash
grep -n "AdminReportSection\|AdminReportFileSlot" src/pages/ServiceOrders/RealDetail/EditableReportSection.tsx src/pages/ServiceOrders/RealDetail/EditableReportSection.test.tsx
```

Expected: no output.

- [ ] **Step 4: Run the renamed test file**

```bash
npx vitest run src/pages/ServiceOrders/RealDetail/EditableReportSection.test.tsx
```

Expected: all 6 tests pass (heading + both slots render; single-report upload with no status change; second report marks `answered`; replace deletes the old file; delete failure doesn't surface an error; failed persist keeps the selected file).

- [ ] **Step 5: Commit**

```bash
git add -A src/pages/ServiceOrders/RealDetail/EditableReportSection.tsx src/pages/ServiceOrders/RealDetail/EditableReportSection.test.tsx
git commit -m "refactor: rename AdminReportSection to EditableReportSection"
```

---

### Task 3: Let orthodontists see the editable report section

**Files:**
- Modify: `src/pages/ServiceOrders/RealDetail/index.tsx:7` (import) and `:141` (role branch)
- Modify: `src/pages/ServiceOrders/RealDetail/index.test.tsx:223-238` (existing orthodontist read-only test → editable test)

**Interfaces:**
- Consumes: `EditableReportSection` from `./EditableReportSection` (Task 2), `ReportSection` from `./ReportSection` (unchanged).

- [ ] **Step 1: Write the failing test — replace the orthodontist read-only assertion with an editable-section assertion**

In `src/pages/ServiceOrders/RealDetail/index.test.tsx`, replace the last test (currently lines 223-238):

```tsx
it('shows the read-only report section for the orthodontist who owns the order', async () => {
    mockedUseAuth.mockReturnValue({
      user: { uid: 'firebase_123456' } as never,
      role: 'orthodontist',
      loading: false,
      signIn: vi.fn(),
      signOut: vi.fn(),
    })
    renderDetail('3')

    await screen.findByRole('heading', { name: 'Assistente Automático - Filial Paulista' })
    expect(
      screen.getByRole('heading', { name: 'Relatório de Programação' }),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Relatório do Sumário')).not.toBeInTheDocument()
  })
```

with:

```tsx
it('shows the editable report upload section for the orthodontist who owns the order', async () => {
    mockedUseAuth.mockReturnValue({
      user: { uid: 'firebase_123456' } as never,
      role: 'orthodontist',
      loading: false,
      signIn: vi.fn(),
      signOut: vi.fn(),
    })
    renderDetail('3')

    expect(
      await screen.findByRole('heading', { name: 'Relatório de Programação' }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Relatório do Sumário')).toBeInTheDocument()
  })
```

Leave every other test in the file untouched, including the `documentation_center` read-only test right above it (lines 212-221) and the admin editable test (lines 196-210) — both stay correct as-is.

- [ ] **Step 2: Run the test file to verify the new test fails**

```bash
npx vitest run src/pages/ServiceOrders/RealDetail/index.test.tsx
```

Expected: FAIL — `shows the editable report upload section for the orthodontist who owns the order` fails because `screen.getByLabelText('Relatório do Sumário')` doesn't find an element (the orthodontist still gets the read-only `ReportSection`, which has no form label). All other tests in the file still pass.

- [ ] **Step 3: Widen the role check in `index.tsx`**

In `src/pages/ServiceOrders/RealDetail/index.tsx`, change the import on line 7:

```tsx
import AdminReportSection from './AdminReportSection'
```

to:

```tsx
import EditableReportSection from './EditableReportSection'
```

And change line 141 from:

```tsx
      {role === 'admin' ? <AdminReportSection os={os} /> : <ReportSection os={os} />}
```

to:

```tsx
      {role === 'admin' || role === 'orthodontist' ? (
        <EditableReportSection os={os} />
      ) : (
        <ReportSection os={os} />
      )}
```

- [ ] **Step 4: Run the test file to verify it passes**

```bash
npx vitest run src/pages/ServiceOrders/RealDetail/index.test.tsx
```

Expected: PASS — all tests in the file succeed, including the new orthodontist editable-section test and the still-passing `documentation_center` read-only test.

- [ ] **Step 5: Run the full test suite and lint to check for regressions**

```bash
npm test
npm run lint
```

Expected: both commands exit 0 — no other file references the old `AdminReportSection`/`AdminReportFileSlot` names (confirmed during planning via a repo-wide grep), and TypeScript/ESLint have no complaints about the renamed imports or the new JSX branch.

- [ ] **Step 6: Commit**

```bash
git add src/pages/ServiceOrders/RealDetail/index.tsx src/pages/ServiceOrders/RealDetail/index.test.tsx
git commit -m "feat: let orthodontists send report and report summary on their own service orders"
```
