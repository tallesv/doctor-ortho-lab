import { FileText, Users, Building2, ListChecks, CreditCard, type LucideIcon } from 'lucide-react'
import type { ParseKeys } from 'i18next'
import type { Role } from '@/@types'

export interface NavItem {
  labelKey: ParseKeys
  path: string
  icon: LucideIcon
  roles: Role[]
}

export const NAV_ITEMS: NavItem[] = [
  { labelKey: 'nav.patients', path: '/centro/pacientes', icon: Users, roles: ['documentation_center'] },
  { labelKey: 'nav.serviceOrders', path: '/centro/ordens-de-servico', icon: FileText, roles: ['documentation_center'] },
  { labelKey: 'nav.branches', path: '/centro/filiais', icon: Building2, roles: ['documentation_center'] },
  { labelKey: 'nav.registerOrthodontist', path: '/centro/ortodontistas', icon: Users, roles: ['documentation_center'] },
  { labelKey: 'nav.credits', path: '/centro/creditos', icon: CreditCard, roles: ['documentation_center'] },

  { labelKey: 'nav.queue', path: '/admin', icon: ListChecks, roles: ['admin'] },
  { labelKey: 'nav.documentationCenters', path: '/admin/centros-de-documentacao', icon: Building2, roles: ['admin'] },
  { labelKey: 'nav.registerOrthodontist', path: '/admin/ortodontistas', icon: Users, roles: ['admin'] },
]
