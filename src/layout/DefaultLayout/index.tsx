import { useState } from 'react'
import { Outlet } from 'react-router'
import { useAuth } from '@/hooks/auth'
import Navbar from './Navbar'
import Sidebar from './Sidebar'

export default function DefaultLayout() {
  const { role } = useAuth()
  const [collapsed, setCollapsed] = useState(false)

  return (
    <div className="flex h-screen flex-col bg-gray-100 dark:bg-gray-900">
      <Navbar onToggleSidebar={() => setCollapsed((prev) => !prev)} />
      <div className="flex flex-1 overflow-hidden">
        <Sidebar role={role} collapsed={collapsed} />
        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
