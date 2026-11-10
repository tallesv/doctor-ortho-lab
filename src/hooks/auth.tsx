import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth'
import { toast } from 'sonner'
import { auth } from '@/config/firebase'
import { api } from '@/client/api'
import type { Role } from '@/@types'
import i18n from '@/config/i18n'
import { useSyncUserLocale } from '@/hooks/useSyncUserLocale'

interface AuthContextValue {
  user: FirebaseUser | null
  role: Role | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

interface UserRecord {
  user_type: string
  admin: boolean
  status?: string
  locale?: string | null
}

// Only an explicit pending/rejected blocks: a record without `status` (API
// predating the approval migration) keeps today's behavior.
function isAwaitingApproval(userRecord: UserRecord) {
  return userRecord.status === 'pending' || userRecord.status === 'rejected'
}

// The main app's broader user_type enum includes several values unrelated to
// this module (manager, medic, staff, auxiliar, aluno — clinic-side roles);
// only these two carry meaning here. `admin` is a separate, manually-set
// flag, independent of user_type, and always takes priority when present.
function mapUserRecordToRole(userRecord: UserRecord): Role | null {
  if (userRecord.admin === true) return 'admin'
  if (userRecord.user_type === 'documentation_center') return 'documentation_center'
  if (userRecord.user_type === 'dentist') return 'admin'
  return null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<FirebaseUser | null>(null)
  const [role, setRole] = useState<Role | null>(null)
  const [locale, setLocale] = useState<string | null | undefined>()
  const [loading, setLoading] = useState(true)

  // Only for a signed-in user whose role resolved (not one about to be signed out).
  useSyncUserLocale(role ? user?.uid : undefined, locale)

  useEffect(() => {
    let latestRequestId = 0

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      const requestId = ++latestRequestId
      setLoading(true)
      setUser(firebaseUser)
      // Don't let the previous user's role/locale ride along with the new uid.
      setRole(null)
      setLocale(undefined)

      if (!firebaseUser) {
        setRole(null)
        setLocale(undefined)
        setLoading(false)
        return
      }

      let resolvedRole: Role | null = null
      let awaitingApproval = false
      let resolvedLocale: string | null | undefined
      try {
        const userRecord = await api<UserRecord>(`/users/${firebaseUser.uid}`)
        // Checked before the role, and regardless of `admin`: a pending
        // center must not get in, even with an admin flag set on itself.
        awaitingApproval = isAwaitingApproval(userRecord)
        if (!awaitingApproval) resolvedRole = mapUserRecordToRole(userRecord)
        resolvedLocale = userRecord.locale
      } catch (error) {
        console.error("Failed to fetch the signed-in user's role", error)
      }

      // A newer onAuthStateChanged invocation has since started (sign-out,
      // token refresh, account switch mid-flight) — let it own the final
      // state instead of overwriting it with this now-stale result.
      if (requestId !== latestRequestId) return

      if (!resolvedRole) {
        // Not a recognized user of this module (unmapped user_type), or the
        // lookup failed — either way, sign out rather than leave a signed-in
        // user with no role: GuestRoute only checks `user`, not `role`, so
        // that combination bounces forever between `/` and `/login`.
        toast.error(
          awaitingApproval
            ? i18n.t('notApprovedMessage')
            : i18n.t('auth:accessFailed'),
        )
        try {
          await firebaseSignOut(auth)
        } catch (signOutError) {
          console.error('Failed to sign out after resolving no role', signOutError)
          setRole(null)
          setLoading(false)
        }
        return
      }

      setLocale(resolvedLocale)
      setRole(resolvedRole)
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

// eslint-disable-next-line react-refresh/only-export-components -- context provider and its consumer hook are intentionally colocated
export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
