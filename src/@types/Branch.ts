export interface Branch {
  id: string
  documentationCenterId: string
  name: string
  createdAt: string
  // Client-side-only stubs — the real API returns neither field. Kept on
  // the type (rather than removed) so Service Orders' still-mocked pages,
  // which read both, keep compiling and working unchanged until that
  // domain's own backend integration resolves them for real.
  documentationCenterName: string
  creditBalance: number
}

export interface CreateBranchInput {
  firebaseId: string
  name: string
}
