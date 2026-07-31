import { Outlet } from 'react-router'

export default function LoginLayout() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100 p-4 dark:bg-gray-900">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <div className="mb-6 flex flex-col items-center gap-2">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-xl text-lg font-bold text-white"
            style={{ background: 'linear-gradient(45deg, #123fcb 0%, #00b7f2 100%)' }}
          >
            D
          </div>
          <span className="text-xl font-semibold">
            <span style={{ color: '#2563eb' }}>Doctor</span>
            <span style={{ color: '#0ea5e9' }}>Ortho</span>
          </span>
        </div>
        <Outlet />
      </div>
    </div>
  )
}
