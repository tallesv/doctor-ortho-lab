export interface RealUser {
  id: string
  name: string
  email: string
  firebaseId: string
  userType: string
  // Present on every real user record (confirmed against the shared
  // backend's full User model), but only actually consumed today by the
  // Documentation Centers admin list — left optional so the many other
  // RealUser fixtures/constructions across the app (orthodontist
  // search-select, etc.) don't need to supply them.
  createdAt?: string
  creditAmount?: number | null
}
