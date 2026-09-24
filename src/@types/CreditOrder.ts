export interface CreditOrder {
  id: string
  quantity: number
  value: number
  status: string
  orderTransaction: string | null
  createdAt: string
}

export interface CreateCreditOrderInput {
  firebaseId: string
  quantity: number
  value: number
  cardHolder: string
  cardTaxId: string
  cardEncrypted: string
}
