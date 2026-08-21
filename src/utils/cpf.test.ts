import { describe, it, expect } from 'vitest'
import { formatCpf, isValidCpf } from './cpf'

describe('formatCpf', () => {
  it('formats progressively as digits are typed', () => {
    expect(formatCpf('1')).toBe('1')
    expect(formatCpf('111')).toBe('111')
    expect(formatCpf('1114')).toBe('111.4')
    expect(formatCpf('111444777')).toBe('111.444.777')
    expect(formatCpf('11144477735')).toBe('111.444.777-35')
  })

  it('strips non-digit characters before formatting', () => {
    expect(formatCpf('111.444.777-35')).toBe('111.444.777-35')
  })

  it('truncates input beyond 11 digits', () => {
    expect(formatCpf('111444777355555')).toBe('111.444.777-35')
  })
})

describe('isValidCpf', () => {
  it('accepts a valid formatted CPF', () => {
    expect(isValidCpf('111.444.777-35')).toBe(true)
  })

  it('accepts a valid unformatted CPF', () => {
    expect(isValidCpf('11144477735')).toBe(true)
  })

  it('rejects a CPF with an invalid check digit', () => {
    expect(isValidCpf('111.444.777-36')).toBe(false)
  })

  it('rejects an all-repeated-digit string', () => {
    expect(isValidCpf('111.111.111-11')).toBe(false)
  })

  it('rejects the wrong length', () => {
    expect(isValidCpf('123')).toBe(false)
  })

  it('rejects an empty string', () => {
    expect(isValidCpf('')).toBe(false)
  })
})
