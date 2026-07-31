import type { Role } from './Role'

export interface User {
  id: string
  email: string
  cpf: string
  dateOfBirth: string
  name?: string
  role: Role
  createdAt: string
}
