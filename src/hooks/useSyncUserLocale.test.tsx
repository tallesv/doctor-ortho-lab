import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor, act } from '@testing-library/react'
import { api } from '@/client/api'
import i18n, { getCurrentLanguage } from '@/config/i18n'
import { useSyncUserLocale } from './useSyncUserLocale'

vi.mock('@/client/api', () => ({ api: vi.fn() }))
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))

const mockedApi = vi.mocked(api)

describe('useSyncUserLocale', () => {
  beforeEach(async () => {
    mockedApi.mockReset()
    mockedApi.mockResolvedValue(undefined)
    await i18n.changeLanguage('pt-BR')
  })

  it('applies the saved profile locale', async () => {
    renderHook(() => useSyncUserLocale('uid1', 'en'))
    await waitFor(() => expect(getCurrentLanguage()).toBe('en'))
    expect(mockedApi).not.toHaveBeenCalled()
  })

  it.each([null, 'fr', 'pt', ''])('saves the current language when the profile has %j', (saved) => {
    renderHook(() => useSyncUserLocale('uid1', saved))
    expect(mockedApi).toHaveBeenCalledWith('/users/uid1', {
      method: 'PATCH',
      body: JSON.stringify({ locale: 'pt-BR' }),
    })
  })

  it('saves a language picked after login', async () => {
    renderHook(() => useSyncUserLocale('uid1', 'pt-BR'))
    expect(mockedApi).not.toHaveBeenCalled()
    await act(() => i18n.changeLanguage('es'))
    expect(mockedApi).toHaveBeenCalledWith('/users/uid1', {
      method: 'PATCH',
      body: JSON.stringify({ locale: 'es' }),
    })
  })

  it('a new user on the same tab gets their own locale', async () => {
    const { rerender } = renderHook(({ id, loc }) => useSyncUserLocale(id, loc), {
      initialProps: { id: 'uidA', loc: 'es' },
    })
    await waitFor(() => expect(getCurrentLanguage()).toBe('es'))
    rerender({ id: 'uidB', loc: 'en' })
    await waitFor(() => expect(getCurrentLanguage()).toBe('en'))
    expect(mockedApi).not.toHaveBeenCalled()
  })

  it('a failed save keeps the picked language', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockedApi.mockRejectedValue(new Error('boom'))
    renderHook(() => useSyncUserLocale('uid1', 'pt-BR'))
    await act(() => i18n.changeLanguage('es'))
    await waitFor(() => expect(errorSpy).toHaveBeenCalled())
    expect(getCurrentLanguage()).toBe('es')
    errorSpy.mockRestore()
  })
})
