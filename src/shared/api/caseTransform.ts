function snakeToCamel(key: string): string {
  return key.replace(/_([a-z0-9])/g, (_, char: string) => char.toUpperCase())
}

function camelToSnake(key: string): string {
  return key.replace(/[A-Z]/g, (char) => `_${char.toLowerCase()}`)
}

function isIdKey(camelKey: string): boolean {
  return camelKey === 'id' || camelKey.endsWith('Id')
}

function transformDeep(
  value: unknown,
  convertKey: (key: string) => string,
  normalizeIds: boolean,
): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => transformDeep(item, convertKey, normalizeIds))
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, val]) => {
        const newKey = convertKey(key)
        const newVal = transformDeep(val, convertKey, normalizeIds)
        // Rails always returns integer primary/foreign keys; this app's
        // established convention is string ids everywhere (route params,
        // object keys, comparisons) — normalize once, here, at the boundary.
        const normalized =
          normalizeIds && isIdKey(newKey) && typeof newVal === 'number' ? String(newVal) : newVal
        return [newKey, normalized]
      }),
    )
  }
  return value
}

export function keysToCamelCase<T>(value: unknown): T {
  return transformDeep(value, snakeToCamel, true) as T
}

export function keysToSnakeCase(value: unknown): unknown {
  return transformDeep(value, camelToSnake, false)
}
