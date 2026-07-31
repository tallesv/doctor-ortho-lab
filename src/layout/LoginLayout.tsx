import { Outlet } from 'react-router'
import Wordmark from '@/components/Wordmark'

export default function LoginLayout() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100 p-4 dark:bg-gray-900">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <Wordmark size="lg" className="mb-6 flex-col" />
        <Outlet />
      </div>
    </div>
  )
}
