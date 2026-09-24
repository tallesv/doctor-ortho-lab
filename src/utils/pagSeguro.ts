declare global {
  interface Window {
    PagSeguro?: {
      encryptCard: (params: {
        publicKey: string
        holder: string
        number: string
        expMonth: string
        expYear: string
        securityCode: string
      }) => Promise<{ encryptedCard?: string; hasErrors?: boolean; errors?: unknown[] }>
    }
  }
}

const PAGSEGURO_SCRIPT_SRC =
  'https://assets.pagseguro.com.br/checkout-sdk-js/rc/dist/browser/pagseguro.min.js'

let scriptPromise: Promise<void> | null = null

// Loaded lazily, on first actual use — not as a side effect of importing
// this module. doctor-ortho's own version injects the script unconditionally
// at import time (so it loads on every page view whether a payment is ever
// attempted or not) and has no promise gating `encryptCard` against the
// script still being in flight; both are fixed here.
function loadPagSeguroScript(): Promise<void> {
  if (window.PagSeguro) return Promise.resolve()

  // If we have a cached scriptPromise but the script is not in the DOM anymore,
  // it means it was removed (e.g., in a test cleanup), so reset it
  if (scriptPromise && !document.head.querySelector('script[src*="pagseguro"]')) {
    scriptPromise = null
  }

  if (scriptPromise) return scriptPromise

  scriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = PAGSEGURO_SCRIPT_SRC
    script.addEventListener('load', () => resolve())
    script.addEventListener('error', () => {
      scriptPromise = null
      reject(new Error('Failed to load the PagSeguro checkout script.'))
    })
    document.head.appendChild(script)
  })
  return scriptPromise
}

export interface CardData {
  holder: string
  number: string
  expMonth: string
  expYear: string
  securityCode: string
}

export async function encryptCardPagSeguro(cardData: CardData): Promise<string> {
  await loadPagSeguroScript()
  const result = await window.PagSeguro!.encryptCard({
    publicKey: import.meta.env.VITE_PAGSEGURO_PUBLIC_KEY,
    ...cardData,
  })
  if (!result.encryptedCard) {
    throw new Error('Failed to encrypt card data.')
  }
  return result.encryptedCard
}
