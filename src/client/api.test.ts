import { describe, it, expect, vi, beforeEach } from 'vitest'
import { api, ApiError } from './api'

vi.mock('@/config/firebase', () => ({
  auth: { currentUser: null },
}))

import { auth } from '@/config/firebase'

describe('api', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    ;(auth as { currentUser: unknown }).currentUser = null
  })

  it('calls fetch against the configured base URL', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    )

    const result = await api<{ ok: boolean }>('/users')

    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3000/api/users',
      expect.objectContaining({ headers: expect.any(Headers) }),
    )
    expect(result).toEqual({ ok: true })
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

  it('throws an ApiError with the response status when the response is not ok', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('error', { status: 404 }))

    await expect(api('/users/1')).rejects.toBeInstanceOf(ApiError)
    await expect(api('/users/1')).rejects.toMatchObject({ status: 404 })
  })

  it('returns undefined for a 204 No Content response', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 204 }))

    const result = await api('/users/1')

    expect(result).toBeUndefined()
  })
})
