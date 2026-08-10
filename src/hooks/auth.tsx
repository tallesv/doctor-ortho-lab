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

const KNOWN_ROLES: Role[] = ['documentation_center', 'orthodontist', 'admin']

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<FirebaseUser | null>(null)
  const [role, setRole] = useState<Role | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setLoading(true)
      setUser(firebaseUser)

      if (firebaseUser) {
        // Read fresh per auth-state change (not module scope) so it reflects
        // the current env in both real builds and tests using vi.stubEnv —
        // reuses the same flag src/main.tsx gates the mock REST API behind,
        // so the role mock below can never ship active against a real
        // backend build.
        const useMocks = import.meta.env.VITE_USE_MOCKS === 'true'

        // Role is read from a custom claim on the Firebase ID token. This
        // assumes the backend sets a `role` claim — unconfirmed against the
        // main app's real role model (see CLAUDE.md's Auth & Roles open question).
        try {
          const tokenResult = await getIdTokenResult(firebaseUser)
          const claimedRole = tokenResult.claims.role as Role | undefined
          const isKnownRole = KNOWN_ROLES.includes(claimedRole as Role)
          // TEMPORARY (dev-only, gated by VITE_USE_MOCKS): backend doesn't
          // set a `role` claim yet, or may set one outside this app's known
          // set. Mock every signed-in user as Documentation Center until the
          // real claim is wired up and confirmed against CLAUDE.md's Auth &
          // Roles open question. Against a real backend build, an
          // unrecognized/missing claim resolves to `null` instead — the same
          // as before this mock existed.
          setRole(isKnownRole ? (claimedRole as Role) : useMocks ? 'documentation_center' : null)
        } catch (error) {
          // If we can't read the token's claims at all, still resolve to the
          // same temporary mock (when enabled) rather than leaving `role`
          // null — a null role with a set `user` is what causes GuestRoute
          // and RootRedirect to bounce the user between `/` and `/login`
          // forever.
          console.error('Failed to read role claim from the ID token', error)
          setRole(useMocks ? 'documentation_center' : null)
        }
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

// eslint-disable-next-line react-refresh/only-export-components -- context provider and its consumer hook are intentionally colocated
export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
