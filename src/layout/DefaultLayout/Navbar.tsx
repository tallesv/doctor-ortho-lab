import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Menu, Sun, Moon } from 'lucide-react'
import Wordmark from '@/components/Wordmark'
import LanguageSwitcher from '@/components/LanguageSwitcher'
import NotificationBell from '@/components/NotificationBell'
import { useTheme } from '@/hooks/useTheme'
import { useAuth } from '@/hooks/auth'

interface NavbarProps {
  onToggleSidebar: () => void
}

export default function Navbar({ onToggleSidebar }: NavbarProps) {
  const { t } = useTranslation()
  const { theme, toggleTheme } = useTheme()
  const { user, signOut } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const [isSigningOut, setIsSigningOut] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return

    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false)
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [menuOpen])

  async function handleSignOut() {
    setIsSigningOut(true)
    await signOut()
    setMenuOpen(false)
    setIsSigningOut(false)
  }

  return (
    <header className="flex h-16 items-center justify-between border-b border-gray-200 bg-white px-4 dark:border-gray-700 dark:bg-gray-800">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label={t('navbar.toggleSidebar')}
          className="cursor-pointer rounded-md p-2 text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700"
        >
          <Menu size={20} />
        </button>
        <Link to="/home">
          <Wordmark size="sm" />
        </Link>
      </div>
      <div className="flex items-center gap-3">
        <NotificationBell />
        <LanguageSwitcher />
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={t('navbar.toggleTheme')}
          className="cursor-pointer rounded-md p-2 text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700"
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={t('navbar.userMenu')}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-sky-500 text-sm font-semibold text-white"
          >
            U
          </button>
          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-11 z-10 w-56 rounded-lg border border-gray-200 bg-white p-2 shadow-lg dark:border-gray-700 dark:bg-gray-800"
            >
              {user?.email && (
                <p className="truncate px-2 py-1.5 text-xs text-gray-500 dark:text-gray-400">
                  {user.email}
                </p>
              )}
              <hr className="my-1 border-gray-200 dark:border-gray-700" />
              <button
                type="button"
                role="menuitem"
                onClick={handleSignOut}
                disabled={isSigningOut}
                className="w-full cursor-pointer rounded-md px-2 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50 dark:text-gray-300 dark:hover:bg-gray-700"
              >
                🚪 {isSigningOut ? t('navbar.signingOut') : t('navbar.signOut')}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
