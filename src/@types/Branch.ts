export interface Branch {
  id: string
  documentationCenterId: string
  documentationCenterName: string
  name: string
  city: string
  state: string
  creditBalance: number
  createdAt: string
}

export interface CreateBranchInput {
  name: string
  city: string
  state: string
}
