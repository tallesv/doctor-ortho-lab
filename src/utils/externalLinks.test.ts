import { describe, it, expect, afterEach, vi } from 'vitest'
import { getDoctorOrthoSignUpUrl, getDoctorOrthoForgotPasswordUrl } from './externalLinks'

describe('externalLinks', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('points to the production doctor-ortho URL when VITE_APP_ENV is production', () => {
    vi.stubEnv('VITE_APP_ENV', 'production')

    expect(getDoctorOrthoSignUpUrl()).toBe('https://doctor-ortho.vercel.app/sign-up')
    expect(getDoctorOrthoForgotPasswordUrl()).toBe(
      'https://doctor-ortho.vercel.app/forgot-password',
    )
  })

  it('points to the staging doctor-ortho URL when VITE_APP_ENV is anything else (including unset locally)', () => {
    vi.stubEnv('VITE_APP_ENV', '')

    expect(getDoctorOrthoSignUpUrl()).toBe(
      'https://doctor-ortho-git-staging-tallesvs-projects.vercel.app/sign-up',
    )
    expect(getDoctorOrthoForgotPasswordUrl()).toBe(
      'https://doctor-ortho-git-staging-tallesvs-projects.vercel.app/forgot-password',
    )
  })
})
