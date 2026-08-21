import { useMutation, useQueryClient } from '@tanstack/react-query'
import { initializeApp, deleteApp, FirebaseError } from 'firebase/app'
import { getAuth, createUserWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth'
import { toast } from 'sonner'
import { api } from '@/client/api'
import { app } from '@/config/firebase'

export interface CreateOrthodontistAccountInput {
  name: string
  email: string
  cpf: string
}

interface MutationResult {
  emailSent: boolean
}

// Thrown specifically so the calling form (CreateOrthodontistAccountModal)
// can show an inline error under the Email field instead of the generic
// toast this hook shows for every other failure.
export class EmailAlreadyInUseError extends Error {}

export function useCreateOrthodontistAccountMutation() {
  const queryClient = useQueryClient()

  return useMutation<MutationResult, Error, CreateOrthodontistAccountInput>({
    mutationFn: async ({ name, email, cpf }) => {
      // A secondary, throwaway Firebase App instance — creating a user via
      // the primary `auth` export would sign the current admin/center out
      // of their own session, since createUserWithEmailAndPassword signs in
      // as the newly created user on whichever app instance it's called on.
      const secondaryApp = initializeApp(app.options, `secondary-${Date.now()}`)
      const secondaryAuth = getAuth(secondaryApp)

      try {
        let credentialUser: { delete: () => Promise<void> }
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
            body: JSON.stringify({ name, email, cpf: cpf.replace(/\D/g, '') }),
          })
        } catch (error) {
          // Roll back so a retry doesn't immediately fail Step 1 with
          // auth/email-already-in-use for an account with no Rails record.
          await credentialUser.delete()
          throw error
        }

        try {
          await sendPasswordResetEmail(secondaryAuth, email)
        } catch {
          // Both accounts already exist correctly at this point — no
          // confirmed way to delete the Rails-side record, so this is
          // surfaced as a warning rather than rolled back or failed.
          return { emailSent: false }
        }

        return { emailSent: true }
      } finally {
        await deleteApp(secondaryApp)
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
      // CreateOrthodontistAccountModal) — no generic toast for it.
      if (error instanceof EmailAlreadyInUseError) return
      toast.error('Não foi possível criar a conta.')
    },
  })
}
