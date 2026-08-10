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

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<FirebaseUser | null>(null)
  const [role, setRole] = useState<Role | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser)

      if (firebaseUser) {
        // Role is read from a custom claim on the Firebase ID token. This
        // assumes the backend sets a `role` claim — unconfirmed against the
        // main app's real role model (see CLAUDE.md's Auth & Roles open question).
        const tokenResult = await getIdTokenResult(firebaseUser)
        // TEMPORARY: backend doesn't set a `role` claim yet. Mock every
        // signed-in user as Documentation Center until that's wired up.
        setRole((tokenResult.claims.role as Role | undefined) ?? 'documentation_center')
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
