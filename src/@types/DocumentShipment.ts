export interface DocumentShipment {
  id: string
  /** YYYY-MM-DD */
  takenOn: string
  recipient: { id: string; name: string; email: string }
  clinic: { id: string; name: string }
  targetPatientId: string | null
  createdAt: string
}

export interface UserClinic {
  id: string
  name: string
  personal: boolean
}
