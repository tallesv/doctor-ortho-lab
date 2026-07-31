import { NAV_ITEMS, type NavItem } from './paths'
import type { Role } from '@/@types'

export function getAccessiblePaths(role: Role | null): NavItem[] {
  if (!role) return []
  return NAV_ITEMS.filter((item) => item.roles.includes(role))
}
