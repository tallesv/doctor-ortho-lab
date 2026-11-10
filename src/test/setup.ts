import '@testing-library/jest-dom/vitest'

/**
 * Why test files mock `@/config/firebase` individually
 * ---------------------------------------------------
 * `src/config/firebase.ts` calls `getAuth(app)` at module scope, which throws
 * when no Firebase env vars are set (tests run without a `.env`). Any test that
 * loads a module importing it — directly, or indirectly because a bare
 * `vi.mock('<module>')` automock still loads the real module to infer its shape
 * — must stub it: `vi.mock('@/config/firebase', () => ({ auth: {} }))`.
 *
 * That stub is intentionally NOT hoisted into this shared setup file:
 * `src/config/firebase.test.ts` asserts on the real module's exports and
 * `src/hooks/auth.test.tsx` additionally mocks `firebase/auth` with its own
 * shape, so a global mock here would break them. Keep it per-file.
 */

// Mock window.matchMedia
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: query.includes('dark') ? false : true,
    media: query,
    onchange: null,
    addListener: () => {}, // deprecated
    removeListener: () => {}, // deprecated
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
  }),
})

// jsdom's navigator is en-US; the whole suite asserts pt-BR text.
import i18n from '@/config/i18n'
await i18n.changeLanguage('pt-BR')
