import { describe, it, expect } from 'vitest'
import { formatCpf } from './cpf'

describe('formatCpf', () => {
  it('formats a full 11-digit CPF with dots and a dash', () => {
    expect(formatCpf('12345678901')).toBe('123.456.789-01')
  })

  it('strips non-digit characters before formatting', () => {
    expect(formatCpf('123.456.789-01')).toBe('123.456.789-01')
  })

  it('formats partial input as the user types', () => {
    expect(formatCpf('123')).toBe('123')
    expect(formatCpf('1234')).toBe('123.4')
    expect(formatCpf('123456789')).toBe('123.456.789')
  })

  it('truncates input longer than 11 digits', () => {
    expect(formatCpf('123456789012345')).toBe('123.456.789-01')
  })

  it('returns an empty string for empty input', () => {
    expect(formatCpf('')).toBe('')
  })
})
