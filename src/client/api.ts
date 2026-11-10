import { auth } from '@/config/firebase'
import { getCurrentLanguage } from '@/config/i18n'

export class ApiError extends Error {
  status: number
  /**
   * Parsed response body when the backend sent one (e.g. Rails validation
   * errors), otherwise `undefined`. Callers can surface it instead of the
   * generic status message.
   */
  body?: unknown

  constructor(status: number, message: string, body?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
  }
}

/**
 * Best-effort read of an error response body: JSON when possible, raw text
 * otherwise, `undefined` when the body is empty or unreadable. Never throws —
 * a failure here must not mask the original HTTP error.
 */
async function readErrorBody(response: Response): Promise<unknown> {
  try {
    return await response.clone().json()
  } catch {
    try {
      const text = await response.text()
      return text === '' ? undefined : text
    } catch {
      return undefined
    }
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  // Read per call, not at module scope: keeps this testable independent of
  // whatever .env happens to be present on the machine running the tests.
  const baseURL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001'
  const headers = new Headers(options.headers)
  // Only declare a JSON body when we actually send a serialized one. FormData
  // (future file uploads) must keep the browser-generated multipart boundary.
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  headers.set('X-Locale', getCurrentLanguage())

  const token = await auth.currentUser?.getIdToken()
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(`${baseURL}${path}`, { ...options, headers })

  if (!response.ok) {
    throw new ApiError(
      response.status,
      `Request failed: ${response.status}`,
      await readErrorBody(response),
    )
  }

  if (response.status === 204) {
    return undefined as T
  }

  return response.json() as Promise<T>
}
