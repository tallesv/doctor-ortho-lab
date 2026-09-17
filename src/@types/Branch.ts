export interface Branch {
  id: string
  documentationCenterId: string
  name: string
  createdAt: string
}

export interface CreateBranchInput {
  firebaseId: string
  name: string
}
