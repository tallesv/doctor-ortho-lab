import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { encryptCardPagSeguro } from './pagSeguro'

const VALID_CARD = {
  holder: 'Maria Silva',
  number: '1234567890123456',
  expMonth: '01',
  expYear: '2030',
  securityCode: '123',
}

describe('encryptCardPagSeguro', () => {
  beforeEach(() => {
    document.head.querySelectorAll('script[src*="pagseguro"]').forEach((script) => script.remove())
    delete (window as { PagSeguro?: unknown }).PagSeguro
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('encrypts card data using window.PagSeguro once it is already available, with the configured public key', async () => {
    vi.stubEnv('VITE_PAGSEGURO_PUBLIC_KEY', 'test-public-key')
    const encryptCard = vi.fn().mockResolvedValue({ encryptedCard: 'encrypted-value' })
    window.PagSeguro = { encryptCard }

    const result = await encryptCardPagSeguro(VALID_CARD)

    expect(result).toBe('encrypted-value')
    expect(encryptCard).toHaveBeenCalledWith({
      publicKey: 'test-public-key',
      ...VALID_CARD,
    })
  })

  it('does not inject a script tag when window.PagSeguro is already set', async () => {
    window.PagSeguro = { encryptCard: vi.fn().mockResolvedValue({ encryptedCard: 'x' }) }

    await encryptCardPagSeguro(VALID_CARD)

    expect(document.head.querySelectorAll('script[src*="pagseguro"]')).toHaveLength(0)
  })

  it('throws when PagSeguro does not return an encrypted card', async () => {
    window.PagSeguro = {
      encryptCard: vi.fn().mockResolvedValue({ hasErrors: true, errors: ['invalid'] }),
    }

    await expect(encryptCardPagSeguro(VALID_CARD)).rejects.toThrow(
      'Failed to encrypt card data.',
    )
  })

  it('loads the PagSeguro script before encrypting when window.PagSeguro is not yet set', async () => {
    const encryptCard = vi.fn().mockResolvedValue({ encryptedCard: 'encrypted-value' })

    const resultPromise = encryptCardPagSeguro(VALID_CARD)

    const script = document.head.querySelector('script[src*="pagseguro"]')
    expect(script).not.toBeNull()

    // Simulate the SDK attaching itself to `window` and the script finishing
    // its load, the same order a real browser load produces — this is the
    // race `encryptCardPagSeguro` must not lose.
    window.PagSeguro = { encryptCard }
    script!.dispatchEvent(new Event('load'))

    const result = await resultPromise
    expect(result).toBe('encrypted-value')
  })

  it('rejects when the PagSeguro script fails to load', async () => {
    const resultPromise = encryptCardPagSeguro(VALID_CARD)

    const script = document.head.querySelector('script[src*="pagseguro"]')
    script!.dispatchEvent(new Event('error'))

    await expect(resultPromise).rejects.toThrow('Failed to load the PagSeguro checkout script.')
  })
})
