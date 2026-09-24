import { FileText, Users, Building2, ListChecks, CreditCard, type LucideIcon } from 'lucide-react'
import type { Role } from '@/@types'

export interface NavItem {
  label: string
  path: string
  icon: LucideIcon
  roles: Role[]
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Ordens de Serviço', path: '/centro/ordens-de-servico', icon: FileText, roles: ['documentation_center'] },
  { label: 'Filiais', path: '/centro/filiais', icon: Building2, roles: ['documentation_center'] },
  { label: 'Cadastrar Ortodontista', path: '/centro/ortodontistas', icon: Users, roles: ['documentation_center'] },
  { label: 'Créditos', path: '/centro/creditos', icon: CreditCard, roles: ['documentation_center'] },

  { label: 'Fila de Solicitações', path: '/admin', icon: ListChecks, roles: ['admin'] },
  { label: 'Centros de Documentação', path: '/admin/centros-de-documentacao', icon: Building2, roles: ['admin'] },
  { label: 'Cadastrar Ortodontista', path: '/admin/ortodontistas', icon: Users, roles: ['admin'] },
]
