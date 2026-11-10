import { useMutation, useQueryClient } from '@tanstack/react-query'
import { initializeApp, deleteApp, FirebaseError } from 'firebase/app'
import {
  initializeAuth,
  inMemoryPersistence,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
} from 'firebase/auth'
import { toast } from 'sonner'
import { api } from '@/client/api'
import { app } from '@/config/firebase'
import { getCurrentLanguage } from '@/config/i18n'

export interface CreateOrthodontistAccountInput {
  name: string
  email: string
}

interface MutationResult {
  emailSent: boolean
}

// Thrown specifically so the calling form (CadastrarOrtodontistaPage)
// can show an inline error under the Email field instead of the generic
// toast this hook shows for every other failure.
export class EmailAlreadyInUseError extends Error {}

export function useCreateOrthodontistAccountMutation() {
  const queryClient = useQueryClient()

  return useMutation<MutationResult, Error, CreateOrthodontistAccountInput>({
    mutationFn: async ({ name, email }) => {
      // A secondary, throwaway Firebase App instance — creating a user via
      // the primary `auth` export would sign the current admin/center out
      // of their own session, since createUserWithEmailAndPassword signs in
      // as the newly created user on whichever app instance it's called on.
      let secondaryApp: ReturnType<typeof initializeApp> | undefined

      try {
        secondaryApp = initializeApp(app.options, `secondary-${Date.now()}`)
        // In-memory persistence only — the default IndexedDB persistence
        // would leave the newly created user's session (refresh token
        // included) sitting in the admin's/center's browser storage
        // indefinitely, since deleteApp() below does not clean it up.
        const secondaryAuth = initializeAuth(secondaryApp, { persistence: inMemoryPersistence })

        let credentialUser: { delete: () => Promise<void>; uid: string }
        try {
          const credential = await createUserWithEmailAndPassword(
            secondaryAuth,
            email,
            crypto.randomUUID(), // throwaway — never shown/transmitted; the real user sets their own password via the reset-email link below
          )
          credentialUser = credential.user
        } catch (error) {
          if (error instanceof FirebaseError && error.code === 'auth/email-already-in-use') {
            throw new EmailAlreadyInUseError('Este e-mail já possui uma conta.')
          }
          throw error
        }

        try {
          await api('/users', {
            method: 'POST',
            body: JSON.stringify({
              name,
              email,
              firebase_id: credentialUser.uid,
            }),
          })
        } catch (error) {
          // Roll back so a retry doesn't immediately fail Step 1 with
          // auth/email-already-in-use for an account with no Rails record.
          // Guarded: if the delete itself fails, the original `error` above
          // (the real cause) must still be what gets thrown below — not a
          // rejection from this cleanup call.
          await credentialUser.delete().catch(() => {})
          throw error
        }

        try {
          secondaryAuth.languageCode = getCurrentLanguage()
          await sendPasswordResetEmail(secondaryAuth, email)
        } catch {
          // Both accounts already exist correctly at this point — no
          // confirmed way to delete the Rails-side record, so this is
          // surfaced as a warning rather than rolled back or failed.
          return { emailSent: false }
        }

        return { emailSent: true }
      } finally {
        // Guarded: a cleanup failure here must never override whatever the
        // try block was about to return or throw.
        if (secondaryApp) await deleteApp(secondaryApp).catch(() => {})
      }
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      if (result.emailSent) {
        toast.success(
          'Conta criada com sucesso. Enviamos um e-mail para o novo usuário definir a senha.',
        )
      } else {
        toast.warning(
          'Conta criada, mas não foi possível enviar o e-mail. Peça para o usuário usar "Esqueci minha senha" na tela de login.',
        )
      }
    },
    onError: (error) => {
      // EmailAlreadyInUseError is handled inline by the caller (see
      // CadastrarOrtodontistaPage) — no generic toast for it.
      if (error instanceof EmailAlreadyInUseError) return
      toast.error('Não foi possível criar a conta.')
    },
  })
}
