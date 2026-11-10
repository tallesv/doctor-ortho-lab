import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { api, ApiError } from './api'
import i18n from '@/config/i18n'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({
  auth: { currentUser: null },
}))

import { auth } from '@/config/firebase'

describe('api', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    ;(auth as { currentUser: unknown }).currentUser = null
    // Explicit per test: never rely on whatever real .env the machine running
    // these tests happens to have — that ambient state previously leaked a
    // real backend URL into this exact test and broke it. vitest's stubEnv
    // requires a string, so an empty string stands in for "unset" (api.ts
    // treats both the same via `||`).
    vi.stubEnv('VITE_API_BASE_URL', '')
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    await i18n.changeLanguage('pt-BR')
  })

  it('sends the current language in X-Locale', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('{}', { status: 200 }))
    await i18n.changeLanguage('es')

    await api('/users')

    const headers = vi.mocked(fetch).mock.calls[0][1]!.headers as Headers
    expect(headers.get('X-Locale')).toBe('es')
  })

  it('falls back to the default base URL when VITE_API_BASE_URL is unset', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    )

    const result = await api<{ ok: boolean }>('/users')

    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3001/users',
      expect.objectContaining({ headers: expect.any(Headers) }),
    )
    expect(result).toEqual({ ok: true })
  })

  it('calls fetch against VITE_API_BASE_URL when it is set', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://example.com/api')
    vi.mocked(fetch).mockResolvedValue(new Response('{}', { status: 200 }))

    await api('/users')

    expect(fetch).toHaveBeenCalledWith(
      'https://example.com/api/users',
      expect.objectContaining({ headers: expect.any(Headers) }),
    )
  })

  it('attaches the Authorization header when a user is signed in', async () => {
    ;(auth as { currentUser: unknown }).currentUser = {
      getIdToken: vi.fn().mockResolvedValue('token-123'),
    }
    vi.mocked(fetch).mockResolvedValue(new Response('{}', { status: 200 }))

    await api('/users')

    const [, options] = vi.mocked(fetch).mock.calls[0]
    const headers = options?.headers as Headers
    expect(headers.get('Authorization')).toBe('Bearer token-123')
  })

  it('sets a JSON Content-Type only when the request body is a string', async () => {
    // A fresh Response per call — a single instance's body can only be read once.
    vi.mocked(fetch).mockImplementation(async () => new Response('{}', { status: 200 }))

    await api('/users', { method: 'POST', body: JSON.stringify({ a: 1 }) })
    const stringBodyHeaders = vi.mocked(fetch).mock.calls[0][1]?.headers as Headers
    expect(stringBodyHeaders.get('Content-Type')).toBe('application/json')

    await api('/users', { method: 'POST', body: new FormData() })
    const formDataHeaders = vi.mocked(fetch).mock.calls[1][1]?.headers as Headers
    expect(formDataHeaders.get('Content-Type')).toBeNull()

    await api('/users')
    const noBodyHeaders = vi.mocked(fetch).mock.calls[2][1]?.headers as Headers
    expect(noBodyHeaders.get('Content-Type')).toBeNull()
  })

  it('does not override an explicitly provided Content-Type', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('{}', { status: 200 }))

    await api('/users', {
      method: 'POST',
      body: 'a=1',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    })

    const headers = vi.mocked(fetch).mock.calls[0][1]?.headers as Headers
    expect(headers.get('Content-Type')).toBe('application/x-www-form-urlencoded')
  })

  it('throws an ApiError with the response status when the response is not ok', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('error', { status: 404 }))

    await expect(api('/users/1')).rejects.toBeInstanceOf(ApiError)
    await expect(api('/users/1')).rejects.toMatchObject({ status: 404 })
  })

  it('names the thrown error ApiError so error.toString() is identifiable', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('error', { status: 500 }))

    const error = (await api('/users/1').catch((e) => e)) as ApiError

    expect(error.name).toBe('ApiError')
    expect(error.toString()).toContain('ApiError: Request failed: 500')
  })

  it('attaches the parsed JSON error body so callers can surface backend messages', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ errors: { email: ['já cadastrado'] } }), {
        status: 422,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    const error = (await api('/users').catch((e) => e)) as ApiError

    expect(error.status).toBe(422)
    expect(error.body).toEqual({ errors: { email: ['já cadastrado'] } })
  })

  it('falls back to the raw text body when the error response is not JSON', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('Bad Gateway', { status: 502 }))

    const error = (await api('/users').catch((e) => e)) as ApiError

    expect(error.body).toBe('Bad Gateway')
  })

  it('leaves body undefined when the error response has no readable content', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 500 }))

    const error = (await api('/users').catch((e) => e)) as ApiError

    expect(error).toBeInstanceOf(ApiError)
    expect(error.body).toBeUndefined()
  })

  it('returns undefined for a 204 No Content response', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 204 }))

    const result = await api('/users/1')

    expect(result).toBeUndefined()
  })
})
