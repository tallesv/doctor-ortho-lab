import { LayoutDashboard, FileText, Users, Building2, Settings, ListChecks, type LucideIcon } from 'lucide-react'
import type { Role } from '@/@types'

export interface NavItem {
  label: string
  path: string
  icon: LucideIcon
  roles: Role[]
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Visão Geral', path: '/centro', icon: LayoutDashboard, roles: ['documentation_center'] },
  { label: 'Ordens de Serviço', path: '/centro/ordens-de-servico', icon: FileText, roles: ['documentation_center'] },
  { label: 'Ortodontistas', path: '/centro/ortodontistas', icon: Users, roles: ['documentation_center'] },
  { label: 'Filiais', path: '/centro/filiais', icon: Building2, roles: ['documentation_center'] },
  { label: 'Configurações', path: '/centro/configuracoes', icon: Settings, roles: ['documentation_center'] },

  { label: 'Meus Relatórios', path: '/orto', icon: FileText, roles: ['orthodontist'] },
  { label: 'Configurações', path: '/orto/configuracoes', icon: Settings, roles: ['orthodontist'] },

  { label: 'Fila de Solicitações', path: '/admin', icon: ListChecks, roles: ['admin'] },
  { label: 'Centros de Documentação', path: '/admin/centros-de-documentacao', icon: Building2, roles: ['admin'] },
  { label: 'Ortodontistas', path: '/admin/ortodontistas', icon: Users, roles: ['admin'] },
  { label: 'Relatórios', path: '/admin/relatorios', icon: FileText, roles: ['admin'] },
  { label: 'Configurações', path: '/admin/configuracoes', icon: Settings, roles: ['admin'] },
]
