export function formatCpf(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11)
  return digits
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
}

function checkDigit(numbers: number[], length: number): number {
  let sum = 0
  for (let i = 0; i < length; i++) {
    sum += numbers[i] * (length + 1 - i)
  }
  const remainder = (sum * 10) % 11
  return remainder === 10 ? 0 : remainder
}

export function isValidCpf(value: string): boolean {
  const digits = value.replace(/\D/g, '')
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false

  const numbers = digits.split('').map(Number)
  return checkDigit(numbers, 9) === numbers[9] && checkDigit(numbers, 10) === numbers[10]
}
