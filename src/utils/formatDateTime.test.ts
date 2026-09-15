import { describe, it, expect } from 'vitest'
import { formatDateTime } from './formatDateTime'

describe('formatDateTime', () => {
  it('formats an ISO timestamp as DD/MM/YYYY, HH:mm in the America/Sao_Paulo timezone', () => {
    expect(formatDateTime('2026-08-08T10:00:00.000Z')).toBe('08/08/2026, 07:00')
  })

  it('formats a timestamp near midnight without shifting the day incorrectly', () => {
    expect(formatDateTime('2026-08-08T02:30:00.000Z')).toBe('07/08/2026, 23:30')
  })
})
