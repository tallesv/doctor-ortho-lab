export function isValidCpf(cpf: string): boolean {
  const digits = cpf.replace(/\D/g, '')

  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false

  function checkDigit(base: string): number {
    let total = 0
    let factor = base.length + 1
    for (const digit of base) {
      total += Number(digit) * factor--
    }
    const remainder = (total * 10) % 11
    return remainder === 10 ? 0 : remainder
  }

  const base = digits.slice(0, 9)
  const digit1 = checkDigit(base)
  const digit2 = checkDigit(base + digit1)

  return digits === base + String(digit1) + String(digit2)
}
