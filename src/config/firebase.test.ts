import { describe, it, expect, vi } from 'vitest'

const mockApp = { name: 'mock-app' }
const mockAuth = { name: 'mock-auth' }
const mockStorage = { name: 'mock-storage' }

vi.mock('firebase/app', () => ({
  initializeApp: vi.fn(() => mockApp),
}))
vi.mock('firebase/auth', () => ({
  getAuth: vi.fn(() => mockAuth),
}))
vi.mock('firebase/storage', () => ({
  getStorage: vi.fn(() => mockStorage),
}))

describe('config/firebase', () => {
  it('initializes and exports firebase app, auth, and storage', async () => {
    const { app, auth, storage } = await import('./firebase')
    expect(app).toBe(mockApp)
    expect(auth).toBe(mockAuth)
    expect(storage).toBe(mockStorage)
  })
})
