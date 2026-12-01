import { describe, expect, it } from 'vitest'
import { isValidCpf } from './isValidCpf'

describe('isValidCpf', () => {
  it('accepts a valid CPF, masked or not', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true)
    expect(isValidCpf('52998224725')).toBe(true)
  })

  it('rejects repeated digits, wrong check digits and wrong length', () => {
    expect(isValidCpf('111.111.111-11')).toBe(false)
    expect(isValidCpf('529.982.247-24')).toBe(false)
    expect(isValidCpf('529.982')).toBe(false)
  })
})
