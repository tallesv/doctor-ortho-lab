import { NavLink } from 'react-router'
import { useTranslation } from 'react-i18next'
import { getAccessiblePaths } from '@/layout/getAccessiblePaths'
import { cn } from '@/utils/cn'
import type { Role } from '@/@types'

interface SidebarProps {
  role: Role | null
  collapsed: boolean
}

export default function Sidebar({ role, collapsed }: SidebarProps) {
  const { t } = useTranslation()
  const items = getAccessiblePaths(role)

  return (
    <nav
      className={cn(
        'flex flex-col gap-1 border-r border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-800',
        collapsed ? 'w-16' : 'w-[232px]',
      )}
    >
      {items.map(({ labelKey, path, icon: Icon }) => (
        <NavLink
          key={path}
          to={path}
          end
          // Kept in both states: when collapsed the <span> label is gone and
          // only the icon remains, so the link would otherwise have no
          // accessible name.
          aria-label={t(labelKey)}
          title={t(labelKey)}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium',
              isActive
                ? 'bg-sky-50 text-sky-600 dark:bg-sky-950 dark:text-sky-400'
                : 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700',
            )
          }
        >
          <Icon size={18} />
          {!collapsed && <span>{t(labelKey)}</span>}
        </NavLink>
      ))}
    </nav>
  )
}
