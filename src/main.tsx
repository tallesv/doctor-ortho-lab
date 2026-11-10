import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import '@/config/i18n'
import { AuthProvider } from '@/hooks/auth'
import AppRoutes from '@/routes'
import './index.css'

const queryClient = new QueryClient()

async function enableMocking() {
  if (import.meta.env.VITE_USE_MOCKS !== 'true') return
  const { worker } = await import('@/mocks/browser')
  await worker.start({ onUnhandledRequest: 'bypass' })
}

// The app must render even if the mock worker fails to start (e.g. a missing
// mockServiceWorker.js after a bad deploy) — otherwise the user gets a blank page.
enableMocking()
  .catch((error) => {
    console.error('MSW failed to start; continuing without mocks.', error)
  })
  .then(() => {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <BrowserRouter>
          <QueryClientProvider client={queryClient}>
            <AuthProvider>
              <AppRoutes />
              <Toaster richColors position="top-right" />
            </AuthProvider>
          </QueryClientProvider>
        </BrowserRouter>
      </StrictMode>,
    )
  })
