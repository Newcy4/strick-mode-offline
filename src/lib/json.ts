export function parseJson<T>(saved: string, fallback: T, valid: (value: unknown) => value is T): T {
  if (!saved) return fallback
  try {
    const decoded: unknown = JSON.parse(saved)
    if (valid(decoded)) return decoded
  } catch { /* Invalid JSON uses the same fallback as a missing or invalid value. */ }
  return fallback
}

export function stringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(id => typeof id === 'string')
}
