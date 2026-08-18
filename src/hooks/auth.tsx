import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth'
import { auth } from '@/config/firebase'
import { api } from '@/client/api'
import type { Role } from '@/@types'

interface AuthContextValue {
  user: FirebaseUser | null
  role: Role | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

// The main app's broader user_type enum includes several values unrelated to
// this module (manager, medic, staff, auxiliar, aluno — clinic-side roles);
// only these two carry meaning here. `admin` is a separate, manually-set
// flag, independent of user_type, and always takes priority when present.
function mapUserRecordToRole(userRecord: { user_type: string; admin: boolean }): Role | null {
  if (userRecord.admin) return 'admin'
  if (userRecord.user_type === 'documentation_center') return 'documentation_center'
  if (userRecord.user_type === 'dentist') return 'orthodontist'
  return null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<FirebaseUser | null>(null)
  const [role, setRole] = useState<Role | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setLoading(true)
      setUser(firebaseUser)

      if (firebaseUser) {
        try {
          const userRecord = await api<{ user_type: string; admin: boolean }>(
            `/users/${firebaseUser.uid}`,
          )
          setRole(mapUserRecordToRole(userRecord))
        } catch (error) {
          // A null role with a set `user` is exactly what GuestRoute and
          // RootRedirect need to redirect to /login rather than bounce
          // between routes forever.
          console.error("Failed to fetch the signed-in user's role", error)
          setRole(null)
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
