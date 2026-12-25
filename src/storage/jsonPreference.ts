export function readJsonPreference<T>(saved: string, fallback: T, valid: (value: unknown) => value is T): T {
  if (!saved) return fallback
  try {
    const decoded: unknown = JSON.parse(saved)
    if (valid(decoded)) return decoded
  } catch { /* Leave corrupted preferences untouched until the next explicit save. */ }
  return fallback
}

export function stringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(id => typeof id === 'string')
}
