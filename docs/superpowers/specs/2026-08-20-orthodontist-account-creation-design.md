# Orthodontist Account Creation — Design

## Context

Documentation Centers and Admins currently have no way to create an orthodontist's account from within the app. `src/pages/Centro/Settings/index.tsx` and `src/pages/Admin/Settings/index.tsx` are both bare `<Placeholder title="Configurações" />` pages. There's an existing, unrelated, unused "pré-cadastro" mutation (`useUserPreRegisterMutation` in `src/shared/api/Users/useUsersMutation.ts`, `POST /users` with `{ email, dateOfBirth }`) that CLAUDE.md documents as a different flow — the backend creates the Firebase account itself and sends its own invite email. That flow has no UI consumer anywhere and stays untouched; this is a new, separate feature with a different field set (name, email, CPF, no date of birth) and different ownership of the account-creation/emailing steps (frontend-driven, not backend-driven).

This feature: a Center or Admin user fills in an orthodontist's **Name**, **Email**, and **CPF**. The app creates both the Firebase Auth account and the Rails-side user record, then emails the new orthodontist a link to set their own password — no plaintext password is ever generated for display or transmission.

## A. Backend contract

`POST /users` with body `{ name, email, cpf, firebase_id }` (CPF sent as digits-only, e.g. `"12345678900"`; `firebase_id` is the UID of the Firebase Auth account the frontend just created in Step 1 below, snake_case per this backend's convention — see `orthodontist_firebase_id` in `useCreateBranchServiceOrder`, `src/shared/api/RealServiceOrders/index.ts`, for the same pattern). **Confirmed** by Talles, 2026-08-21:

- The request body includes `firebase_id` so the backend can link the Rails record to the Firebase Auth account — not resolved by email server-side as previously assumed.
- This endpoint has **no invite-email side effect** — unlike the older, unused pre-register flow (`useUserPreRegisterMutation`, see Context above), calling this endpoint does not trigger the backend to send its own account-creation email, so there's no risk of it conflicting with or duplicating this feature's own `sendPasswordResetEmail` call.
- The endpoint sets `user_type: 'dentist'` server-side automatically, without the client sending it explicitly.
- CPF is expected digits-only rather than formatted (`000.000.000-00`).
- The response shape is not relied upon by this feature beyond a 2xx/4xx status — no data from the response is read. (This one remains a design choice, not something requiring backend confirmation.)

## B. Account creation flow

Because the *frontend* now creates the Firebase Auth account (unlike the old pre-register flow, where the backend did it), three external calls happen in sequence inside one mutation, each with distinct failure handling:

**1. Create the Firebase Auth user**, via a throwaway secondary Firebase App instance:

```ts
let secondaryApp: ReturnType<typeof initializeApp> | undefined
try {
  secondaryApp = initializeApp(app.options, `secondary-${Date.now()}`)
  // In-memory persistence only — the default IndexedDB persistence would
  // leave the newly created user's session (refresh token included)
  // sitting in the admin's/center's browser storage indefinitely, since
  // deleteApp() below does not clean it up.
  const secondaryAuth = initializeAuth(secondaryApp, { persistence: inMemoryPersistence })
  const credential = await createUserWithEmailAndPassword(
    secondaryAuth,
    email,
    crypto.randomUUID(), // throwaway — never shown/transmitted; real user sets their own password via the reset-email link
  )
  // ...steps 2 and 3 below...
} finally {
  // Guarded: a cleanup failure here must never override whatever the try
  // block was about to return or throw.
  if (secondaryApp) await deleteApp(secondaryApp).catch(() => {})
}
```

Using a *secondary* app instance (rather than the module-level `auth` from `src/config/firebase.ts`) is required: `createUserWithEmailAndPassword` signs in as the newly created user on whichever app instance it's called against. Calling it on the primary `auth` would sign the admin/center out of their own session mid-action. The secondary instance is discarded (`deleteApp`) once the mutation settles, success or failure. `initializeApp` and `initializeAuth` both run inside the `try` so a throw in either is still covered by the `finally`'s cleanup; `secondaryApp` stays `undefined` only when `initializeApp` itself never ran, in which case there's genuinely nothing to delete.

- Fails (most likely `auth/email-already-in-use`) → inline error under the Email field, stop. Steps 2 and 3 don't run.
- Any other Firebase Auth error → generic error toast, stop.

**2. `POST /users`** with `{ name, email, cpf, firebase_id }` (Section A).

- Fails → **roll back**: `await credential.user.delete()` on the secondary auth instance (permitted without re-authentication since the account was created seconds earlier in the same session), then show a generic error toast. This keeps a retry clean — without the rollback, a second attempt would immediately fail Step 1 with `auth/email-already-in-use` for an account that has no corresponding Rails record and can never be completed.

**3. `sendPasswordResetEmail(secondaryAuth, email)`** — Firebase's built-in "set your password" email, sent last, once both the Firebase and Rails records exist.

- Fails → **no rollback** (both accounts already exist correctly at this point, and there's no confirmed way to delete the Rails-side record). Show a distinct warning toast telling the admin the account was created but the email failed, and the new user should use "Esqueci minha senha" on the login page instead.

On full success: success toast, invalidate the `['users']` query key (so `useOrthodontistsQuery`, and any future orthodontist list, picks up the new account), close the modal.

This is deliberately an email-link flow, not a literal "here is your password" email: Firebase's client SDK has no way to send custom email text (only its fixed hosted templates — password reset, email verification, sign-in link), and this repo has no Cloud Functions or Firebase Extensions set up to send custom-content email. The reset-link flow is also the more secure default (no plaintext password ever transmitted) and needs no new backend/infra work.

## C. CPF validation and masking

New `src/utils/cpf.ts`:

- `formatCpf(value: string): string` — strips non-digits, applies a progressive `000.000.000-00` mask as the user types (via a `register('cpf', { onChange })` handler that rewrites `event.target.value`, same technique used for any masked-input field in this codebase's `react-hook-form` forms).
- `isValidCpf(value: string): boolean` — real CPF checksum validation (two check digits, standard modulo-11 algorithm), rejecting both malformed input and all-repeated-digit strings (e.g. `111.111.111-11`, which pass a naive length check but are always invalid).

The form's `zod` schema refines `cpf` through `isValidCpf`, blocking submission client-side on an invalid CPF — same shape as `NewBranchModal`'s `branchSchema` (`react-hook-form` + `zodResolver`).

## D. UI

- **`src/pages/Settings/CreateOrthodontistAccountModal.tsx`** (new): the Name/Email/CPF form in a `Modal` (`src/components/Modal.tsx`), structurally identical to `NewBranchModal` — `Input` fields, a submit `Button` with `isLoading`, `reset()` + `onClose()` on success. Lives in a new shared top-level folder rather than under `Centro/` or `Admin/`, mirroring how `src/pages/ServiceOrders/RealDetail/` is already shared across roles instead of duplicated per-role.
- **`src/pages/Centro/Settings/index.tsx`** and **`src/pages/Admin/Settings/index.tsx`**: both replace their bare `<Placeholder title="Configurações" />` with a page heading ("Configurações") and a "Criar conta de ortodontista" button that opens the shared modal — the same header-plus-button layout `CentroBranchesPage` already uses for "+ Filial".
- **`src/pages/Orto/Settings`** is untouched — this feature is Centro/Admin only.

## E. Error handling

All errors surface via `sonner` toast (matching the rest of the app), except the one inline case:

| Failure point | Handling |
|---|---|
| `auth/email-already-in-use` | Inline error under the Email field: "Este e-mail já possui uma conta." |
| Any other Firebase Auth creation error | Generic toast: "Não foi possível criar a conta." |
| `POST /users` failure | Rollback (delete Firebase user) + generic toast: "Não foi possível criar a conta." Field-specific backend validation messages (e.g. duplicate CPF) are **not** individually mapped — the real Rails validation error shape for this endpoint isn't confirmed (see Section A), so this is left generic rather than guessed at. |
| `sendPasswordResetEmail` failure | Distinct warning toast: account exists, but ask the user to use "Esqueci minha senha" on login instead. No rollback. |

## Testing

- **`src/utils/cpf.test.ts`**: mask formatting at various input lengths; checksum validation for valid CPFs, invalid check digits, and all-repeated-digit rejection.
- **`src/shared/api/Users/useCreateOrthodontistAccountMutation.test.tsx`**: mocks `firebase/auth` (`createUserWithEmailAndPassword`, `sendPasswordResetEmail`, `deleteApp`) and `api()` to cover: full success path; Step 1 failure (no further calls made); Step 2 failure (confirms `user.delete()` rollback is called); Step 3 failure (confirms rollback is **not** called).
- **`src/pages/Settings/CreateOrthodontistAccountModal.test.tsx`**: required-field validation, invalid-CPF/invalid-email block submission, modal closes and form resets on success.
- Both Settings pages get a minimal render test confirming the button opens the modal (matching `Branches/index.test.tsx`'s existing coverage of `NewBranchModal`'s trigger).

## Non-goals

- No list/management UI for existing orthodontist accounts — this is account *creation* only.
- No field-specific mapping of backend validation errors (flagged above as a follow-up once the real error shape is confirmed).
- No changes to the existing, unused `useUserPreRegisterMutation`/`PreRegisterUserInput` pre-register flow — unrelated, out of scope, left as-is.
- No changes to `src/pages/Orto/Settings`.
- No UI ever displays or transmits the throwaway Firebase password — it's generated, used once, and discarded within the same mutation call.
